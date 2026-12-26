-- Two-way classroom / share codes, teacher-visible student link codes, and day-scoped BII sign-out.
-- Automatic cutoff applies to BII sessions only. Teacher sessions and parent accounts are never signed out.

alter table public.student_daily_work_logs drop constraint if exists student_daily_work_logs_end_reason_check;
alter table public.student_daily_work_logs
  add constraint student_daily_work_logs_end_reason_check
  check (end_reason is null or end_reason in ('manual', 'handoff', 'replaced', 'cutoff', 'teacher'));

-- Teachers (and in-scope staff) can read the active teacher invite and parent share code for a student they see.
create or replace function public.list_student_link_codes(p_owner_id uuid, p_child_id text)
returns table (code text, source text, display_name text, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if not private.staff_sees_student(p_owner_id, p_child_id) then
    raise exception 'This student is not in your classes.' using errcode = '42501';
  end if;
  return query
    select i.code, 'teacher'::text, i.display_name, i.expires_at
      from public.parent_invites i
     where i.owner_id = p_owner_id and i.child_id = p_child_id
       and i.redeemed_at is null and i.expires_at > now()
    union all
    select c.code, 'parent'::text, c.display_name, c.expires_at
      from public.parent_share_codes c
     where c.owner_id = p_owner_id and c.child_id = p_child_id
       and c.revoked_at is null and c.expires_at > now();
end $$;

-- Teacher remote sign-out of an active BII session. Refuses teacher / staff / parent sessions.
create or replace function public.sign_out_bii_session(p_session_id uuid, p_note text default null)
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
  v_role text;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select s.o_role into v_role from private.current_staff_profile() s;
  if v_role = 'bii' and not public.is_admin() then
    raise exception 'Only a teacher can remotely sign a BII out.' using errcode = '42501';
  end if;
  select * into v_row from public.student_daily_work_logs l where l.id = p_session_id;
  if not found then
    raise exception 'That session was not found.' using errcode = '42501';
  end if;
  if v_row.staff_role <> 'bii' then
    raise exception 'Only a BII session can be signed out this way.' using errcode = '42501';
  end if;
  if not private.staff_sees_student(v_row.owner_id, v_row.child_id) then
    raise exception 'This student is not in your classes.' using errcode = '42501';
  end if;
  update public.student_daily_work_logs l
     set ended_at = coalesce(l.ended_at, greatest(v_now, l.session_start_at)),
         end_reason = coalesce(l.end_reason, 'teacher'),
         end_note = coalesce(nullif(left(btrim(coalesce(p_note, '')), 200), ''), l.end_note, 'Signed out by the teacher'),
         last_active_at = v_now
   where l.id = p_session_id
  returning * into v_row;
  return query select v_row.id, v_row.owner_id, v_row.child_id, v_row.work_date, v_row.staff_user_id,
    v_row.staff_display_name, v_row.staff_role, v_row.first_connected_at, v_row.last_active_at,
    v_row.session_start_at, v_row.session_end_at, v_row.ended_at, v_row.end_reason, v_row.end_note;
end $$;

-- After-school cutoff: end still-active BII sessions that started before today's cutoff.
-- p_cutoff is local "HH:MM" (default 15:30). Teacher sessions are left running.
create or replace function public.apply_bii_daily_cutoff(p_cutoff text default '15:30')
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_cut time;
  v_at timestamptz;
  v_n integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  begin
    v_cut := coalesce(nullif(btrim(p_cutoff), ''), '15:30')::time;
  exception when others then
    v_cut := time '15:30';
  end;
  v_at := (current_date + v_cut)::timestamp AT TIME ZONE current_setting('TimeZone');
  if now() < v_at then
    return 0;
  end if;
  update public.student_daily_work_logs l
     set ended_at = greatest(v_at, l.session_start_at),
         end_reason = 'cutoff',
         end_note = coalesce(l.end_note, 'Signed out at the after-school cutoff'),
         last_active_at = greatest(l.last_active_at, v_at)
   where l.staff_role = 'bii'
     and l.ended_at is null
     and l.session_start_at < v_at
     and private.session_effective_end(l.session_end_at, l.ended_at) > now()
     and (
       l.staff_user_id = v_uid
       or private.staff_sees_student(l.owner_id, l.child_id)
     );
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.list_student_link_codes(uuid, text) from public, anon;
grant execute on function public.list_student_link_codes(uuid, text) to authenticated;
revoke all on function public.sign_out_bii_session(uuid, text) from public, anon;
grant execute on function public.sign_out_bii_session(uuid, text) to authenticated;
revoke all on function public.apply_bii_daily_cutoff(text) from public, anon;
grant execute on function public.apply_bii_daily_cutoff(text) to authenticated;
