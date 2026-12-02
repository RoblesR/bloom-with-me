-- Bloom With Me: staff and parent roles (on top of bloom_init + classroom).
--
--   staff_members     BII / teacher / staff accounts, granted by a Bloom admin. A staff member sees the
--                     consented classroom students in their scope: every class (all_classes), the classes
--                     an admin assigned them (staff_classrooms), and classes they teach themselves.
--   staff_classrooms  which classes a staff member covers. Admins manage it.
--   parent_invites    one-time link codes (8 characters, 14 days) that staff, or the account that holds a
--                     child's profile, create for a parent or guardian.
--   parent_links      a parent account linked to one child profile. Created only by redeeming an invite
--                     (or by the project owner in the SQL editor). Parents read their linked child's work,
--                     never anyone else's, and can't change it.
--   student_reviews   staff "reviewed" marks with a fixed status (no free-text notes about children).
--
-- Kid sign-in (photo card plus favorite picture in classroom mode) is unchanged.
-- Helpers that must bypass RLS live in the unexposed "private" schema, so they are not API endpoints.
-- Idempotent: safe to run more than once.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ───────────────────────── tables ─────────────────────────
create table if not exists public.staff_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  role text not null default 'staff' check (role in ('bii', 'teacher', 'staff')),
  all_classes boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists staff_members_created_by on public.staff_members (created_by);
alter table public.staff_members enable row level security;

create table if not exists public.staff_classrooms (
  staff_id uuid not null references public.staff_members (user_id) on delete cascade,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, classroom_id)
);
create index if not exists staff_classrooms_classroom on public.staff_classrooms (classroom_id);
alter table public.staff_classrooms enable row level security;

-- Unambiguous 8-character codes (no 0/O/1/I). Uses only random bytes of a v4 UUID.
create or replace function private.new_invite_code()
returns text language sql volatile security invoker set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(b, i) % 32) + 1, 1), '' order by o)
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) r,
       unnest(array[0, 1, 2, 3, 4, 5, 9, 10]) with ordinality as t(i, o)
$$;

create table if not exists public.parent_invites (
  code text primary key default private.new_invite_code() check (code ~ '^[A-Z2-9]{8}$'),
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz
);
create index if not exists parent_invites_child on public.parent_invites (owner_id, child_id);
create index if not exists parent_invites_created_by on public.parent_invites (created_by);
create index if not exists parent_invites_redeemed_by on public.parent_invites (redeemed_by);
alter table public.parent_invites enable row level security;

create table if not exists public.parent_links (
  parent_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  display_name text not null check (char_length(display_name) between 1 and 40),
  invite_code text,
  linked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (parent_user_id, owner_id, child_id)
);
create index if not exists parent_links_child on public.parent_links (owner_id, child_id);
create index if not exists parent_links_linked_by on public.parent_links (linked_by);
alter table public.parent_links enable row level security;

create table if not exists public.student_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  status text not null check (status in ('on-track', 'needs-practice', 'great-week')),
  reviewed_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reviewer_name text check (char_length(reviewer_name) <= 80),
  reviewed_at timestamptz not null default now()
);
create index if not exists student_reviews_child on public.student_reviews (owner_id, child_id, reviewed_at desc);
create index if not exists student_reviews_reviewed_by on public.student_reviews (reviewed_by);
alter table public.student_reviews enable row level security;

-- Covering indexes for older foreign keys the new policies lean on.
create index if not exists classroom_students_parent on public.classroom_students (parent_id, child_id);
create index if not exists classrooms_teacher on public.classrooms (teacher_id);

-- ───────────────────────── helpers (private, SECURITY DEFINER) ─────────────────────────
create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (select 1 from public.staff_members where user_id = (select auth.uid()))
$$;

create or replace function private.staff_sees_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.staff_members m
    where m.user_id = (select auth.uid())
      and (m.all_classes
           or exists (select 1 from public.staff_classrooms sc where sc.staff_id = m.user_id and sc.classroom_id = p_classroom)
           or exists (select 1 from public.classrooms c where c.id = p_classroom and c.teacher_id = m.user_id)))
$$;

-- Staff see a student only while the parent's classroom consent is on, and only in a class in their scope.
create or replace function private.staff_sees_student(p_owner uuid, p_child text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classroom_students s
    where s.parent_id = p_owner and s.child_id = p_child and s.parent_consent
      and private.staff_sees_classroom(s.classroom_id))
$$;

create or replace function private.parent_linked(p_owner uuid, p_child text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parent_links l
                 where l.parent_user_id = (select auth.uid()) and l.owner_id = p_owner and l.child_id = p_child)
$$;

create or replace function private.can_view_child(p_owner uuid, p_child text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_child is not null and (private.parent_linked(p_owner, p_child) or private.staff_sees_student(p_owner, p_child))
$$;

-- Which child a synced family row belongs to: tracing:<child>:<id>, lessons:progress:<child>,
-- confusion:<id> (child id inside the value). Everything else (phrases, photos, child list) is not shared.
create or replace function private.family_row_child(p_key text, p_value jsonb)
returns text language sql immutable security invoker set search_path = '' as $$
  select case
    when p_key like 'tracing:%' then nullif(split_part(p_key, ':', 2), '')
    when p_key like 'lessons:progress:%' then nullif(split_part(p_key, ':', 3), '')
    when p_key like 'confusion:%' then p_value ->> 'childId'
    else null end
$$;

create or replace function private.can_view_family_row(p_owner uuid, p_key text, p_value jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    -- The family's weekly lesson plan (card words for homework results): shared with anyone who can see
    -- at least one of that account's children.
    when p_key like 'lessons:week:%' then
      exists (select 1 from public.parent_links l where l.parent_user_id = (select auth.uid()) and l.owner_id = p_owner)
      or exists (select 1 from public.classroom_students s
                 where s.parent_id = p_owner and s.parent_consent and private.staff_sees_classroom(s.classroom_id))
    when private.family_row_child(p_key, p_value) is null then false
    else private.can_view_child(p_owner, private.family_row_child(p_key, p_value))
  end
$$;

-- Classroom turn log: the child's own parent account, a linked parent, or staff in scope (with consent).
create or replace function private.class_child_visible(p_classroom uuid, p_child text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classroom_students s
    where s.classroom_id = p_classroom and s.child_id = p_child
      and (s.parent_id = (select auth.uid())
           or private.parent_linked(s.parent_id, s.child_id)
           or (s.parent_consent and private.staff_sees_classroom(p_classroom))))
$$;

-- Redeem a link code: the parent inserts { invite_code } and this fills in the child. One use, 14 days.
-- With no signed-in user (the owner in the SQL editor) a row can be inserted directly.
create or replace function private.parent_links_redeem()
returns trigger language plpgsql security definer set search_path = '' as $$
declare inv public.parent_invites;
begin
  if (select auth.uid()) is null then
    if new.invite_code is null then return new; end if;
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select * into inv from public.parent_invites
   where code = upper(btrim(coalesce(new.invite_code, ''))) for update;
  if not found or inv.redeemed_at is not null or inv.expires_at < now() then
    raise exception 'That link code is not valid or has expired. Ask your child''s teacher for a new one.' using errcode = '22023';
  end if;
  new.parent_user_id := (select auth.uid());
  new.owner_id := inv.owner_id;
  new.child_id := inv.child_id;
  new.display_name := inv.display_name;
  new.linked_by := inv.created_by;
  new.invite_code := inv.code;
  new.created_at := now();
  update public.parent_invites set redeemed_by = (select auth.uid()), redeemed_at = now() where code = inv.code;
  return new;
end $$;
drop trigger if exists parent_links_redeem on public.parent_links;
create trigger parent_links_redeem before insert on public.parent_links
  for each row execute function private.parent_links_redeem();

-- Reviewer name comes from the staff record, not from the client.
create or replace function private.student_reviews_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.reviewed_by := (select auth.uid());
  new.reviewed_at := now();
  new.reviewer_name := coalesce((select nullif(display_name, '') from public.staff_members where user_id = (select auth.uid())), 'Bloom team');
  return new;
end $$;
drop trigger if exists student_reviews_stamp on public.student_reviews;
create trigger student_reviews_stamp before insert on public.student_reviews
  for each row execute function private.student_reviews_stamp();

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.new_invite_code(), private.is_staff(), private.staff_sees_classroom(uuid),
  private.staff_sees_student(uuid, text), private.parent_linked(uuid, text), private.can_view_child(uuid, text),
  private.family_row_child(text, jsonb), private.can_view_family_row(uuid, text, jsonb),
  private.class_child_visible(uuid, text) to authenticated;

-- Fix the two older warnings while here (fixed search_path).
alter function public.classroom_students_stamp() set search_path = public;
alter function public.org_key_is_public(text) set search_path = public;

-- ───────────────────────── policies: new tables ─────────────────────────
drop policy if exists "staff: read own or admin" on public.staff_members;
create policy "staff: read own or admin" on public.staff_members
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "staff: admins add" on public.staff_members;
create policy "staff: admins add" on public.staff_members
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "staff: admins update" on public.staff_members;
create policy "staff: admins update" on public.staff_members
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "staff: admins remove" on public.staff_members;
create policy "staff: admins remove" on public.staff_members
  for delete to authenticated using ((select public.is_admin()));

drop policy if exists "staff_classrooms: read own or admin" on public.staff_classrooms;
create policy "staff_classrooms: read own or admin" on public.staff_classrooms
  for select to authenticated using (staff_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "staff_classrooms: admins add" on public.staff_classrooms;
create policy "staff_classrooms: admins add" on public.staff_classrooms
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "staff_classrooms: admins remove" on public.staff_classrooms;
create policy "staff_classrooms: admins remove" on public.staff_classrooms
  for delete to authenticated using ((select public.is_admin()));

drop policy if exists "invites: read own, own child or staff in scope" on public.parent_invites;
create policy "invites: read own, own child or staff in scope" on public.parent_invites
  for select to authenticated
  using (created_by = (select auth.uid()) or owner_id = (select auth.uid()) or private.staff_sees_student(owner_id, child_id));
drop policy if exists "invites: staff in scope or the child's account creates" on public.parent_invites;
create policy "invites: staff in scope or the child's account creates" on public.parent_invites
  for insert to authenticated
  with check (created_by = (select auth.uid())
              and (owner_id = (select auth.uid()) or private.staff_sees_student(owner_id, child_id))
              and redeemed_by is null and redeemed_at is null
              and expires_at <= now() + interval '30 days');
drop policy if exists "invites: creator, child's account or admin deletes" on public.parent_invites;
create policy "invites: creator, child's account or admin deletes" on public.parent_invites
  for delete to authenticated
  using (created_by = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_admin()));
-- (No update policy: only the redeem trigger marks an invite as used.)

drop policy if exists "links: parent, child's account or staff in scope reads" on public.parent_links;
create policy "links: parent, child's account or staff in scope reads" on public.parent_links
  for select to authenticated
  using (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid()) or private.staff_sees_student(owner_id, child_id));
drop policy if exists "links: parent redeems a code" on public.parent_links;
create policy "links: parent redeems a code" on public.parent_links
  for insert to authenticated with check (parent_user_id = (select auth.uid()));
drop policy if exists "links: parent, child's account, staff in scope or admin removes" on public.parent_links;
create policy "links: parent, child's account, staff in scope or admin removes" on public.parent_links
  for delete to authenticated
  using (parent_user_id = (select auth.uid()) or owner_id = (select auth.uid())
         or private.staff_sees_student(owner_id, child_id) or (select public.is_admin()));

drop policy if exists "reviews: staff, linked parent or child's account reads" on public.student_reviews;
create policy "reviews: staff, linked parent or child's account reads" on public.student_reviews
  for select to authenticated
  using (owner_id = (select auth.uid()) or reviewed_by = (select auth.uid()) or private.can_view_child(owner_id, child_id));
drop policy if exists "reviews: staff in scope marks reviewed" on public.student_reviews;
create policy "reviews: staff in scope marks reviewed" on public.student_reviews
  for insert to authenticated
  with check (reviewed_by = (select auth.uid()) and private.staff_sees_student(owner_id, child_id));
drop policy if exists "reviews: reviewer or admin deletes" on public.student_reviews;
create policy "reviews: reviewer or admin deletes" on public.student_reviews
  for delete to authenticated using (reviewed_by = (select auth.uid()) or (select public.is_admin()));

-- ───────────────────────── policies: existing tables (one permissive policy per action) ─────────────────────────
-- parents: admins can look up an account by email to make it staff.
drop policy if exists "parents: own row" on public.parents;
drop policy if exists "parents: read own or admin" on public.parents;
create policy "parents: read own or admin" on public.parents
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "parents: insert own" on public.parents;
create policy "parents: insert own" on public.parents
  for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "parents: update own" on public.parents;
create policy "parents: update own" on public.parents
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists "parents: delete own" on public.parents;
create policy "parents: delete own" on public.parents
  for delete to authenticated using (id = (select auth.uid()));

-- teachers: same rules as before, split so SELECT has one policy.
drop policy if exists "teachers: admins manage" on public.teachers;
drop policy if exists "teachers: admins add" on public.teachers;
create policy "teachers: admins add" on public.teachers
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "teachers: admins update" on public.teachers;
create policy "teachers: admins update" on public.teachers
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "teachers: admins remove" on public.teachers;
create policy "teachers: admins remove" on public.teachers
  for delete to authenticated using ((select public.is_admin()));

-- classrooms: teacher manages own (unchanged); staff in scope can read the class name.
drop policy if exists "classrooms: teacher manages own" on public.classrooms;
drop policy if exists "classrooms: teacher or staff in scope reads" on public.classrooms;
create policy "classrooms: teacher or staff in scope reads" on public.classrooms
  for select to authenticated using (teacher_id = (select auth.uid()) or private.staff_sees_classroom(id));
drop policy if exists "classrooms: teacher creates" on public.classrooms;
create policy "classrooms: teacher creates" on public.classrooms
  for insert to authenticated with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));
drop policy if exists "classrooms: teacher updates own" on public.classrooms;
create policy "classrooms: teacher updates own" on public.classrooms
  for update to authenticated using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));
drop policy if exists "classrooms: teacher deletes own" on public.classrooms;
create policy "classrooms: teacher deletes own" on public.classrooms
  for delete to authenticated using (teacher_id = (select auth.uid()));

-- classroom_students: parent manages own (unchanged); teacher of the class or staff in scope read consented.
drop policy if exists "students: parent manages own children" on public.classroom_students;
drop policy if exists "students: teacher reads consented" on public.classroom_students;
drop policy if exists "students: teacher removes from class" on public.classroom_students;
drop policy if exists "students: parent, teacher or staff in scope reads" on public.classroom_students;
create policy "students: parent, teacher or staff in scope reads" on public.classroom_students
  for select to authenticated
  using (parent_id = (select auth.uid())
         or (parent_consent and (public.is_teacher_of(classroom_id) or private.staff_sees_classroom(classroom_id))));
drop policy if exists "students: parent adds own children" on public.classroom_students;
create policy "students: parent adds own children" on public.classroom_students
  for insert to authenticated with check (parent_id = (select auth.uid()));
drop policy if exists "students: parent updates own children" on public.classroom_students;
create policy "students: parent updates own children" on public.classroom_students
  for update to authenticated using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));
drop policy if exists "students: parent or teacher removes" on public.classroom_students;
create policy "students: parent or teacher removes" on public.classroom_students
  for delete to authenticated using (parent_id = (select auth.uid()) or public.is_teacher_of(classroom_id));

-- demonstrations: one read policy (teacher, own parent, linked parent, staff in scope).
drop policy if exists "demos: teacher reads consented" on public.demonstrations;
drop policy if exists "demos: parent reads own child" on public.demonstrations;
drop policy if exists "demos: teacher, parent or staff reads" on public.demonstrations;
create policy "demos: teacher, parent or staff reads" on public.demonstrations
  for select to authenticated
  using (public.teacher_sees_child(classroom_id, child_id) or private.class_child_visible(classroom_id, child_id));

-- family_kv: own rows (unchanged), the classroom teacher's consented tracing (unchanged), plus a
-- linked parent's or in-scope staff member's read-only view of ONE child's work rows.
drop policy if exists "family_kv: select own" on public.family_kv;
drop policy if exists "family_kv: teacher reads consented tracing" on public.family_kv;
drop policy if exists "family_kv: read own or shared student work" on public.family_kv;
create policy "family_kv: read own or shared student work" on public.family_kv
  for select to authenticated
  using (parent_id = (select auth.uid())
         or public.teacher_reads_tracing(parent_id, key)
         or private.can_view_family_row(parent_id, key, value));

-- ───────────────────────── grants (Data API) ─────────────────────────
revoke all on public.staff_members, public.staff_classrooms, public.parent_invites, public.parent_links,
  public.student_reviews from anon;
grant select, insert, update, delete on public.staff_members to authenticated;
grant select, insert, delete on public.staff_classrooms, public.parent_invites, public.parent_links,
  public.student_reviews to authenticated;
