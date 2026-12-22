-- Timed BII / teacher sessions with a student: start time, end time, early sign-out / hand-off,
-- automatic end when the end time passes, and automatic hand-off when a new BII connects.
-- Multiple timed sessions per student per day are allowed (one row per session).

alter table public.student_daily_work_logs
  drop constraint if exists student_daily_work_logs_owner_id_child_id_staff_user_id_wor_key;

alter table public.student_daily_work_logs
  add column if not exists session_start_at timestamptz,
  add column if not exists session_end_at timestamptz,
  add column if not exists ended_at timestamptz,
  add column if not exists end_reason text,
  add column if not exists end_note text;

update public.student_daily_work_logs
   set session_start_at = coalesce(session_start_at, first_connected_at),
       session_end_at = coalesce(session_end_at, greatest(last_active_at, first_connected_at) + interval '1 hour')
 where session_start_at is null or session_end_at is null;

alter table public.student_daily_work_logs
  alter column session_start_at set not null,
  alter column session_start_at set default now(),
  alter column session_end_at set not null,
  alter column session_end_at set default (now() + interval '1 hour');

alter table public.student_daily_work_logs drop constraint if exists student_daily_work_logs_end_reason_check;
alter table public.student_daily_work_logs
  add constraint student_daily_work_logs_end_reason_check
  check (end_reason is null or end_reason in ('manual', 'handoff', 'replaced'));
alter table public.student_daily_work_logs drop constraint if exists student_daily_work_logs_end_note_check;
alter table public.student_daily_work_logs
  add constraint student_daily_work_logs_end_note_check check (end_note is null or char_length(end_note) <= 200);
alter table public.student_daily_work_logs drop constraint if exists student_daily_work_logs_session_order_check;
alter table public.student_daily_work_logs
  add constraint student_daily_work_logs_session_order_check check (session_end_at > session_start_at);

create index if not exists student_daily_work_logs_child_session_idx
  on public.student_daily_work_logs (owner_id, child_id, session_start_at desc);

-- The moment a session actually stops: the earlier of its scheduled end and an early sign-out.
create or replace function private.session_effective_end(p_end timestamptz, p_ended timestamptz)
returns timestamptz language sql immutable security invoker set search_path = '' as $$
  select least(p_end, coalesce(p_ended, p_end))
$$;

-- Close sessions that are still "active" for this student when a new session starts at p_at:
--  * another staff member's active session -> ended at the new start (hand-off)
--  * this staff member's own active session -> replaced at the new start
-- Future sessions that have not started yet are left alone.
create or replace function private.close_sessions_for_handoff(
  p_owner uuid, p_child text, p_staff uuid, p_at timestamptz, p_by_name text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.student_daily_work_logs l
     set ended_at = greatest(p_at, l.session_start_at),
         end_reason = case when l.staff_user_id = p_staff then 'replaced' else 'handoff' end,
         end_note = case when l.staff_user_id = p_staff then l.end_note
                         else left('Handed off to ' || coalesce(nullif(btrim(p_by_name), ''), 'another staff member'), 200) end,
         last_active_at = greatest(l.last_active_at, greatest(p_at, l.session_start_at))
   where l.owner_id = p_owner and l.child_id = p_child
     and l.ended_at is null
     and l.session_end_at > now()
     and l.session_start_at <= greatest(p_at, now());
end $$;

-- Staff profile (name + role) of the signed-in staff member / teacher / admin.
create or replace function private.current_staff_profile(out o_name text, out o_role text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_teacher boolean;
  v_parent_name text;
  v_parent_email text;
begin
  select nullif(btrim(m.display_name), ''), m.role into o_name, o_role
    from public.staff_members m where m.user_id = v_uid;
  select exists (select 1 from public.teachers t where t.user_id = v_uid) into v_is_teacher;
  select p.display_name, p.email into v_parent_name, v_parent_email from public.parents p where p.id = v_uid;
  o_role := coalesce(o_role, case when v_is_teacher then 'teacher' else 'staff' end);
  o_name := left(coalesce(
    o_name,
    nullif(btrim(v_parent_name), ''),
    nullif(split_part(coalesce(v_parent_email, ''), '@', 1), ''),
    'Bloom team'), 80);
end $$;

create or replace function private.check_session_times(p_start timestamptz, p_end timestamptz)
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_end <= p_start then
    raise exception 'The end time must be after the start time.' using errcode = '22007';
  end if;
  if p_end - p_start > interval '16 hours' then
    raise exception 'A session can be at most 16 hours long.' using errcode = '22007';
  end if;
  if p_end <= now() then
    raise exception 'The end time has already passed. Pick an end time later than now.' using errcode = '22007';
  end if;
end $$;

-- Drop the old one-log-per-day signatures; the new ones take session times.
drop function if exists public.connect_with_parent_code(text, date);
drop function if exists public.record_daily_work_log(uuid, text, date);

create or replace function public.connect_with_parent_code(
  p_code text,
  p_work_date date default current_date,
  p_session_start timestamptz default null,
  p_session_end timestamptz default null
)
returns table (
  owner_id uuid, child_id text, display_name text, staff_user_id uuid,
  staff_display_name text, staff_role text, connected_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_norm text;
  v_code public.parent_share_codes;
  v_name text;
  v_role text;
  v_start timestamptz;
  v_end timestamptz;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if not (public.is_admin()
          or exists (select 1 from public.staff_members m where m.user_id = v_uid)
          or exists (select 1 from public.teachers t where t.user_id = v_uid)) then
    raise exception 'Only staff, BII, or teacher accounts can connect with a parent code.' using errcode = '42501';
  end if;

  v_norm := upper(regexp_replace(coalesce(p_code, ''), '[\s-]+', '', 'g'));
  select * into v_code from public.parent_share_codes sc
   where sc.code = v_norm and sc.revoked_at is null and sc.expires_at > v_now;
  if not found then
    raise exception 'That parent share code is not valid or has expired. Ask the parent for a new one.' using errcode = '22023';
  end if;

  v_start := coalesce(p_session_start, v_now);
  v_end := coalesce(p_session_end, v_start + interval '1 hour');
  perform private.check_session_times(v_start, v_end);
  select s.o_name, s.o_role into v_name, v_role from private.current_staff_profile() s;

  insert into public.staff_student_connections (
    staff_user_id, owner_id, child_id, display_name, staff_display_name, staff_role,
    share_code, connected_by_parent_id, connected_at)
  values (v_uid, v_code.owner_id, v_code.child_id, v_code.display_name, v_name, v_role,
          v_code.code, v_code.parent_user_id, v_now)
  on conflict on constraint staff_student_connections_staff_user_id_owner_id_child_id_key do update set
    display_name = excluded.display_name, staff_display_name = excluded.staff_display_name,
    staff_role = excluded.staff_role, share_code = excluded.share_code,
    connected_by_parent_id = excluded.connected_by_parent_id, connected_at = excluded.connected_at;

  perform private.close_sessions_for_handoff(v_code.owner_id, v_code.child_id, v_uid, v_start, v_name);

  insert into public.student_daily_work_logs (
    owner_id, child_id, work_date, staff_user_id, staff_display_name, staff_role,
    first_connected_at, last_active_at, session_start_at, session_end_at)
  values (v_code.owner_id, v_code.child_id, coalesce(p_work_date, current_date), v_uid, v_name, v_role,
          v_now, v_now, v_start, v_end);

  return query select v_code.owner_id, v_code.child_id, v_code.display_name, v_uid, v_name, v_role, v_now;
end $$;

create or replace function public.record_daily_work_log(
  p_owner_id uuid,
  p_child_id text,
  p_work_date date default current_date,
  p_session_start timestamptz default null,
  p_session_end timestamptz default null
)
returns table (
  id uuid, owner_id uuid, child_id text, work_date date, staff_user_id uuid,
  staff_display_name text, staff_role text, first_connected_at timestamptz, last_active_at timestamptz,
  session_start_at timestamptz, session_end_at timestamptz, ended_at timestamptz,
  end_reason text, end_note text
)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
  v_role text;
  v_start timestamptz;
  v_end timestamptz;
  v_now timestamptz := now();
  v_row public.student_daily_work_logs;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if not private.staff_sees_student(p_owner_id, p_child_id) then
    raise exception 'This student is not in your classes or connected list.' using errcode = '42501';
  end if;
  v_start := coalesce(p_session_start, v_now);
  v_end := coalesce(p_session_end, v_start + interval '1 hour');
  perform private.check_session_times(v_start, v_end);
  select s.o_name, s.o_role into v_name, v_role from private.current_staff_profile() s;

  perform private.close_sessions_for_handoff(p_owner_id, p_child_id, v_uid, v_start, v_name);

  insert into public.student_daily_work_logs (
    owner_id, child_id, work_date, staff_user_id, staff_display_name, staff_role,
    first_connected_at, last_active_at, session_start_at, session_end_at)
  values (p_owner_id, p_child_id, coalesce(p_work_date, current_date), v_uid, v_name, v_role,
          v_now, v_now, v_start, v_end)
  returning * into v_row;

  return query select v_row.id, v_row.owner_id, v_row.child_id, v_row.work_date, v_row.staff_user_id,
    v_row.staff_display_name, v_row.staff_role, v_row.first_connected_at, v_row.last_active_at,
    v_row.session_start_at, v_row.session_end_at, v_row.ended_at, v_row.end_reason, v_row.end_note;
end $$;

-- End my own session now ("End session now" / "Sign out / Hand off" with an optional note).
create or replace function public.end_daily_work_session(p_session_id uuid, p_note text default null)
returns table (
  id uuid, owner_id uuid, child_id text, work_date date, staff_user_id uuid,
  staff_display_name text, staff_role text, first_connected_at timestamptz, last_active_at timestamptz,
  session_start_at timestamptz, session_end_at timestamptz, ended_at timestamptz,
  end_reason text, end_note text
)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.student_daily_work_logs;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  update public.student_daily_work_logs l
     set ended_at = coalesce(l.ended_at, greatest(v_now, l.session_start_at)),
         end_reason = coalesce(l.end_reason, 'manual'),
         end_note = coalesce(nullif(left(btrim(coalesce(p_note, '')), 200), ''), l.end_note),
         last_active_at = v_now
   where l.id = p_session_id and l.staff_user_id = v_uid
  returning * into v_row;
  if not found then
    raise exception 'That session was not found.' using errcode = '42501';
  end if;
  return query select v_row.id, v_row.owner_id, v_row.child_id, v_row.work_date, v_row.staff_user_id,
    v_row.staff_display_name, v_row.staff_role, v_row.first_connected_at, v_row.last_active_at,
    v_row.session_start_at, v_row.session_end_at, v_row.ended_at, v_row.end_reason, v_row.end_note;
end $$;

revoke all on function private.session_effective_end(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.close_sessions_for_handoff(uuid, text, uuid, timestamptz, text) from public, anon, authenticated;
revoke all on function private.current_staff_profile() from public, anon, authenticated;
revoke all on function private.check_session_times(timestamptz, timestamptz) from public, anon, authenticated;

revoke all on function public.connect_with_parent_code(text, date, timestamptz, timestamptz) from public, anon;
grant execute on function public.connect_with_parent_code(text, date, timestamptz, timestamptz) to authenticated;
revoke all on function public.record_daily_work_log(uuid, text, date, timestamptz, timestamptz) from public, anon;
grant execute on function public.record_daily_work_log(uuid, text, date, timestamptz, timestamptz) to authenticated;
revoke all on function public.end_daily_work_session(uuid, text) from public, anon;
grant execute on function public.end_daily_work_session(uuid, text) to authenticated;
