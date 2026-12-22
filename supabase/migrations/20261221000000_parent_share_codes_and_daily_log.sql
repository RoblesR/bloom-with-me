-- Parent-generated share codes (parent -> teacher & BII) and daily staff work log.
-- Allows a signed-in parent to generate an 8-character multi-use code for their child so both a
-- teacher and one or more BIIs/staff can connect under their own signed-in profiles, see the
-- student on their dashboard, and log which BII/teacher worked with each student each day.

-- ───────────────────────── tables ─────────────────────────

create table if not exists public.parent_share_codes (
  code text primary key default private.new_invite_code() check (code ~ '^[A-Z2-9]{8}$'),
  parent_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  revoked_at timestamptz
);
create index if not exists parent_share_codes_parent_idx
  on public.parent_share_codes (parent_user_id, created_at desc);
create index if not exists parent_share_codes_child_idx
  on public.parent_share_codes (owner_id, child_id);
alter table public.parent_share_codes enable row level security;

create table if not exists public.staff_student_connections (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  display_name text not null check (char_length(display_name) between 1 and 40),
  staff_display_name text not null check (char_length(staff_display_name) between 1 and 80),
  staff_role text not null check (staff_role in ('bii', 'teacher', 'staff')),
  share_code text references public.parent_share_codes (code) on delete set null,
  connected_by_parent_id uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now(),
  unique (staff_user_id, owner_id, child_id)
);
create index if not exists staff_student_connections_staff_idx
  on public.staff_student_connections (staff_user_id, connected_at desc);
create index if not exists staff_student_connections_child_idx
  on public.staff_student_connections (owner_id, child_id);
create index if not exists staff_student_connections_parent_idx
  on public.staff_student_connections (connected_by_parent_id);
create index if not exists staff_student_connections_code_idx
  on public.staff_student_connections (share_code);
alter table public.staff_student_connections enable row level security;

create table if not exists public.student_daily_work_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  work_date date not null default current_date,
  staff_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  staff_display_name text not null check (char_length(staff_display_name) between 1 and 80),
  staff_role text not null check (staff_role in ('bii', 'teacher', 'staff')),
  first_connected_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  unique (owner_id, child_id, staff_user_id, work_date)
);
create index if not exists student_daily_work_logs_child_date_idx
  on public.student_daily_work_logs (owner_id, child_id, work_date desc, last_active_at desc);
create index if not exists student_daily_work_logs_staff_date_idx
  on public.student_daily_work_logs (staff_user_id, work_date desc);
alter table public.student_daily_work_logs enable row level security;

-- ───────────────────────── helper updates (private, SECURITY DEFINER) ─────────────────────────

-- Staff see a student either via a consented classroom in their scope OR via a parent share-code connection.
create or replace function private.staff_sees_student(p_owner uuid, p_child text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classroom_students s
    where s.parent_id = p_owner and s.child_id = p_child and s.parent_consent
      and private.staff_sees_classroom(s.classroom_id))
  or exists (
    select 1 from public.staff_student_connections c
    where c.staff_user_id = (select auth.uid()) and c.owner_id = p_owner and c.child_id = p_child)
$$;

create or replace function private.can_view_family_row(p_owner uuid, p_key text, p_value jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_key like 'lessons:week:%' then
      exists (select 1 from public.parent_links l where l.parent_user_id = (select auth.uid()) and l.owner_id = p_owner)
      or exists (select 1 from public.classroom_students s
                 where s.parent_id = p_owner and s.parent_consent and private.staff_sees_classroom(s.classroom_id))
      or exists (select 1 from public.staff_student_connections c
                 where c.staff_user_id = (select auth.uid()) and c.owner_id = p_owner)
    when private.family_row_child(p_key, p_value) is null then false
    else private.can_view_child(p_owner, private.family_row_child(p_key, p_value))
  end
$$;

create or replace function private.student_reviews_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.reviewed_by := (select auth.uid());
  new.reviewed_at := now();
  new.reviewer_name := coalesce(
    (select nullif(btrim(display_name), '') from public.staff_members where user_id = (select auth.uid())),
    (select nullif(btrim(display_name), '') from public.parents where id = (select auth.uid())),
    'Bloom team'
  );
  return new;
end $$;

-- ───────────────────────── RPCs (SECURITY DEFINER, strict auth.uid() checks) ─────────────────────────

create or replace function public.connect_with_parent_code(
  p_code text,
  p_work_date date default current_date
)
returns table (
  owner_id uuid,
  child_id text,
  display_name text,
  staff_user_id uuid,
  staff_display_name text,
  staff_role text,
  connected_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_norm text;
  v_code public.parent_share_codes;
  v_staff_name text;
  v_staff_role text;
  v_is_admin boolean;
  v_is_teacher boolean;
  v_parent_name text;
  v_parent_email text;
  v_date date;
  v_now timestamptz := now();
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;

  select m.display_name, m.role
    into v_staff_name, v_staff_role
    from public.staff_members m
   where m.user_id = v_uid;

  select exists (select 1 from public.admins a where a.user_id = v_uid) into v_is_admin;
  select exists (select 1 from public.teachers t where t.user_id = v_uid) into v_is_teacher;

  if v_staff_role is null and not v_is_admin and not v_is_teacher then
    raise exception 'Only staff, BII, or teacher accounts can connect with a parent code.' using errcode = '42501';
  end if;

  select p.display_name, p.email
    into v_parent_name, v_parent_email
    from public.parents p
   where p.id = v_uid;

  v_staff_role := coalesce(v_staff_role, case when v_is_teacher then 'teacher' else 'staff' end);
  v_staff_name := left(coalesce(
    nullif(btrim(v_staff_name), ''),
    nullif(btrim(v_parent_name), ''),
    nullif(split_part(coalesce(v_parent_email, ''), '@', 1), ''),
    'Bloom team'
  ), 80);

  v_norm := upper(regexp_replace(coalesce(p_code, ''), '[\s-]+', '', 'g'));
  select * into v_code
    from public.parent_share_codes sc
   where sc.code = v_norm
     and sc.revoked_at is null
     and sc.expires_at > v_now;

  if not found then
    raise exception 'That parent share code is not valid or has expired. Ask the parent for a new one.' using errcode = '22023';
  end if;

  v_date := coalesce(p_work_date, current_date);

  insert into public.staff_student_connections (
    staff_user_id, owner_id, child_id, display_name,
    staff_display_name, staff_role, share_code, connected_by_parent_id, connected_at
  )
  values (
    v_uid, v_code.owner_id, v_code.child_id, v_code.display_name,
    v_staff_name, v_staff_role, v_code.code, v_code.parent_user_id, v_now
  )
  on conflict (staff_user_id, owner_id, child_id) do update set
    display_name = excluded.display_name,
    staff_display_name = excluded.staff_display_name,
    staff_role = excluded.staff_role,
    share_code = excluded.share_code,
    connected_by_parent_id = excluded.connected_by_parent_id,
    connected_at = excluded.connected_at;

  insert into public.student_daily_work_logs (
    owner_id, child_id, work_date, staff_user_id,
    staff_display_name, staff_role, first_connected_at, last_active_at
  )
  values (
    v_code.owner_id, v_code.child_id, v_date, v_uid,
    v_staff_name, v_staff_role, v_now, v_now
  )
  on conflict (owner_id, child_id, staff_user_id, work_date) do update set
    staff_display_name = excluded.staff_display_name,
    staff_role = excluded.staff_role,
    last_active_at = excluded.last_active_at;

  return query
  select v_code.owner_id, v_code.child_id, v_code.display_name,
         v_uid, v_staff_name, v_staff_role, v_now;
end $$;

create or replace function public.record_daily_work_log(
  p_owner_id uuid,
  p_child_id text,
  p_work_date date default current_date
)
returns table (
  id uuid,
  owner_id uuid,
  child_id text,
  work_date date,
  staff_user_id uuid,
  staff_display_name text,
  staff_role text,
  first_connected_at timestamptz,
  last_active_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_staff_name text;
  v_staff_role text;
  v_is_teacher boolean;
  v_parent_name text;
  v_parent_email text;
  v_date date;
  v_now timestamptz := now();
  v_row public.student_daily_work_logs;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;

  if not private.staff_sees_student(p_owner_id, p_child_id) then
    raise exception 'This student is not in your classes or connected list.' using errcode = '42501';
  end if;

  select m.display_name, m.role
    into v_staff_name, v_staff_role
    from public.staff_members m
   where m.user_id = v_uid;

  select exists (select 1 from public.teachers t where t.user_id = v_uid) into v_is_teacher;
  select p.display_name, p.email
    into v_parent_name, v_parent_email
    from public.parents p
   where p.id = v_uid;

  v_staff_role := coalesce(v_staff_role, case when v_is_teacher then 'teacher' else 'staff' end);
  v_staff_name := left(coalesce(
    nullif(btrim(v_staff_name), ''),
    nullif(btrim(v_parent_name), ''),
    nullif(split_part(coalesce(v_parent_email, ''), '@', 1), ''),
    'Bloom team'
  ), 80);

  v_date := coalesce(p_work_date, current_date);

  insert into public.student_daily_work_logs (
    owner_id, child_id, work_date, staff_user_id,
    staff_display_name, staff_role, first_connected_at, last_active_at
  )
  values (
    p_owner_id, p_child_id, v_date, v_uid,
    v_staff_name, v_staff_role, v_now, v_now
  )
  on conflict (owner_id, child_id, staff_user_id, work_date) do update set
    staff_display_name = excluded.staff_display_name,
    staff_role = excluded.staff_role,
    last_active_at = excluded.last_active_at
  returning * into v_row;

  return query
  select v_row.id, v_row.owner_id, v_row.child_id, v_row.work_date,
         v_row.staff_user_id, v_row.staff_display_name, v_row.staff_role,
         v_row.first_connected_at, v_row.last_active_at;
end $$;

-- ───────────────────────── policies ─────────────────────────

drop policy if exists "parent_share_codes: read own or admin" on public.parent_share_codes;
create policy "parent_share_codes: read own or admin" on public.parent_share_codes
  for select to authenticated
  using (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "parent_share_codes: parent creates for own or linked child" on public.parent_share_codes;
create policy "parent_share_codes: parent creates for own or linked child" on public.parent_share_codes
  for insert to authenticated
  with check (
    parent_user_id = (select auth.uid())
    and (owner_id = (select auth.uid()) or private.parent_linked(owner_id, child_id))
    and revoked_at is null
    and expires_at <= now() + interval '30 days'
  );

drop policy if exists "parent_share_codes: parent or admin updates" on public.parent_share_codes;
create policy "parent_share_codes: parent or admin updates" on public.parent_share_codes
  for update to authenticated
  using (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()))
  with check (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "parent_share_codes: parent or admin deletes" on public.parent_share_codes;
create policy "parent_share_codes: parent or admin deletes" on public.parent_share_codes
  for delete to authenticated
  using (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "staff_student_connections: read own, parent or viewers" on public.staff_student_connections;
create policy "staff_student_connections: read own, parent or viewers" on public.staff_student_connections
  for select to authenticated
  using (
    staff_user_id = (select auth.uid())
    or owner_id = (select auth.uid())
    or connected_by_parent_id = (select auth.uid())
    or private.can_view_child(owner_id, child_id)
    or (select public.is_admin())
  );

drop policy if exists "staff_student_connections: staff, parent or admin deletes" on public.staff_student_connections;
create policy "staff_student_connections: staff, parent or admin deletes" on public.staff_student_connections
  for delete to authenticated
  using (
    staff_user_id = (select auth.uid())
    or owner_id = (select auth.uid())
    or connected_by_parent_id = (select auth.uid())
    or (select public.is_admin())
  );

drop policy if exists "student_daily_work_logs: read parent, staff or viewers" on public.student_daily_work_logs;
create policy "student_daily_work_logs: read parent, staff or viewers" on public.student_daily_work_logs
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or staff_user_id = (select auth.uid())
    or private.can_view_child(owner_id, child_id)
    or (select public.is_admin())
  );

drop policy if exists "student_daily_work_logs: staff, parent or admin deletes" on public.student_daily_work_logs;
create policy "student_daily_work_logs: staff, parent or admin deletes" on public.student_daily_work_logs
  for delete to authenticated
  using (
    staff_user_id = (select auth.uid())
    or owner_id = (select auth.uid())
    or (select public.is_admin())
  );

-- ───────────────────────── grants ─────────────────────────

grant select, insert, update, delete on public.parent_share_codes to authenticated;
grant select, delete on public.staff_student_connections to authenticated;
grant select, delete on public.student_daily_work_logs to authenticated;

revoke all on function public.connect_with_parent_code(text, date) from public, anon;
grant execute on function public.connect_with_parent_code(text, date) to authenticated;

revoke all on function public.record_daily_work_log(uuid, text, date) from public, anon;
grant execute on function public.record_daily_work_log(uuid, text, date) to authenticated;
