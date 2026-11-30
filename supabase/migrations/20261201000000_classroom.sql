-- Bloom With Me: Classroom / big-screen mode.
-- Teachers run classrooms. Parents link a child to a classroom with explicit consent.
-- Teachers only ever see students whose parent consented, and only in their own classrooms.
-- No biometric data of any kind is stored: children identify themselves by tapping their own
-- photo card (optional favorite-picture check). Idempotent: safe to run more than once.

-- ───────────────────────── teachers ─────────────────────────
create table if not exists public.teachers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);
alter table public.teachers enable row level security;

create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teachers where user_id = auth.uid())
$$;

drop policy if exists "teachers: read own or admin" on public.teachers;
create policy "teachers: read own or admin" on public.teachers
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "teachers: admins manage" on public.teachers;
create policy "teachers: admins manage" on public.teachers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────────────────────── classrooms ─────────────────────────
create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.teachers (user_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at timestamptz not null default now()
);
alter table public.classrooms enable row level security;

create or replace function public.is_teacher_of(p_classroom uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classrooms where id = p_classroom and teacher_id = auth.uid())
$$;

drop policy if exists "classrooms: teacher manages own" on public.classrooms;
create policy "classrooms: teacher manages own" on public.classrooms
  for all to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()) and public.is_teacher());

-- Parents find a classroom by its join code (they can't list classrooms).
create or replace function public.classroom_by_code(p_code text)
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select c.id, c.name from public.classrooms c where c.join_code = upper(trim(p_code))
$$;
revoke all on function public.classroom_by_code(text) from public, anon;
grant execute on function public.classroom_by_code(text) to authenticated;

-- ───────────────────────── classroom_students ─────────────────────────
-- Minimal, parent-provided snapshot: first name, optional photo path, optional favorite picture.
create table if not exists public.classroom_students (
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  child_id text not null check (char_length(child_id) between 1 and 64),
  parent_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  photo_path text check (char_length(photo_path) <= 300),
  picture_password text check (char_length(picture_password) <= 40),
  parent_consent boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (classroom_id, child_id)
);
alter table public.classroom_students enable row level security;

create or replace function public.classroom_students_stamp()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.parent_consent and (tg_op = 'INSERT' or not old.parent_consent) then new.consent_at := now(); end if;
  if not new.parent_consent then new.consent_at := null; end if;
  return new;
end $$;
drop trigger if exists classroom_students_stamp on public.classroom_students;
create trigger classroom_students_stamp before insert or update on public.classroom_students
  for each row execute function public.classroom_students_stamp();

create or replace function public.teacher_sees_child(p_classroom uuid, p_child text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classroom_students s join public.classrooms c on c.id = s.classroom_id
    where s.classroom_id = p_classroom and s.child_id = p_child and s.parent_consent and c.teacher_id = auth.uid())
$$;

drop policy if exists "students: parent manages own children" on public.classroom_students;
create policy "students: parent manages own children" on public.classroom_students
  for all to authenticated using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));
drop policy if exists "students: teacher reads consented" on public.classroom_students;
create policy "students: teacher reads consented" on public.classroom_students
  for select to authenticated using (parent_consent and public.is_teacher_of(classroom_id));
drop policy if exists "students: teacher removes from class" on public.classroom_students;
create policy "students: teacher removes from class" on public.classroom_students
  for delete to authenticated using (public.is_teacher_of(classroom_id));
-- (Teachers have no insert/update policy: only a parent can add a child or give consent.)

-- ───────────────────────── demonstrations ─────────────────────────
create table if not exists public.demonstrations (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null,
  child_id text not null,
  teacher_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  activity text not null check (activity in ('tracing', 'signs', 'phrases')),
  items text[] not null default '{}' check (cardinality(items) <= 50),
  outcome text not null check (outcome in ('success', 'needs-help')),
  demonstrated_at timestamptz not null default now(),
  foreign key (classroom_id, child_id) references public.classroom_students (classroom_id, child_id) on delete cascade
);
create index if not exists demonstrations_class_time on public.demonstrations (classroom_id, demonstrated_at desc);
alter table public.demonstrations enable row level security;

drop policy if exists "demos: teacher logs for consented students" on public.demonstrations;
create policy "demos: teacher logs for consented students" on public.demonstrations
  for insert to authenticated with check (teacher_id = (select auth.uid()) and public.teacher_sees_child(classroom_id, child_id));
drop policy if exists "demos: teacher reads consented" on public.demonstrations;
create policy "demos: teacher reads consented" on public.demonstrations
  for select to authenticated using (public.teacher_sees_child(classroom_id, child_id));
drop policy if exists "demos: teacher deletes own class" on public.demonstrations;
create policy "demos: teacher deletes own class" on public.demonstrations
  for delete to authenticated using (public.is_teacher_of(classroom_id));
drop policy if exists "demos: parent reads own child" on public.demonstrations;
create policy "demos: parent reads own child" on public.demonstrations
  for select to authenticated using (exists (
    select 1 from public.classroom_students s
    where s.classroom_id = demonstrations.classroom_id and s.child_id = demonstrations.child_id and s.parent_id = (select auth.uid())));

-- ───────────── teacher reads a consented student's tracing progress ─────────────
create or replace function public.teacher_reads_tracing(p_parent uuid, p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_key, ':', 1) = 'tracing' and exists (
    select 1 from public.classroom_students s join public.classrooms c on c.id = s.classroom_id
    where s.parent_id = p_parent and s.child_id = split_part(p_key, ':', 2) and s.parent_consent and c.teacher_id = auth.uid())
$$;
drop policy if exists "family_kv: teacher reads consented tracing" on public.family_kv;
create policy "family_kv: teacher reads consented tracing" on public.family_kv
  for select to authenticated using (public.teacher_reads_tracing(parent_id, key));

-- ───────────── storage: classroom/<classroom_id>/<parent_uid>/<file> ─────────────
create or replace function public.parent_in_classroom(p_classroom text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classroom_students where classroom_id::text = p_classroom and parent_id = auth.uid() and parent_consent)
$$;
create or replace function public.teacher_sees_folder(p_classroom text, p_parent text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classroom_students s join public.classrooms c on c.id = s.classroom_id
    where s.classroom_id::text = p_classroom and s.parent_id::text = p_parent and s.parent_consent and c.teacher_id = auth.uid())
$$;

drop policy if exists "bloom-media: classroom parent read own" on storage.objects;
create policy "bloom-media: classroom parent read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'classroom' and (storage.foldername(name))[3] = (select auth.uid())::text);
drop policy if exists "bloom-media: classroom parent write" on storage.objects;
create policy "bloom-media: classroom parent write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'classroom' and (storage.foldername(name))[3] = (select auth.uid())::text
              and public.parent_in_classroom((storage.foldername(name))[2]));
drop policy if exists "bloom-media: classroom parent update" on storage.objects;
create policy "bloom-media: classroom parent update" on storage.objects
  for update to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'classroom' and (storage.foldername(name))[3] = (select auth.uid())::text);
drop policy if exists "bloom-media: classroom parent delete" on storage.objects;
create policy "bloom-media: classroom parent delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'classroom' and (storage.foldername(name))[3] = (select auth.uid())::text);
drop policy if exists "bloom-media: classroom teacher read consented" on storage.objects;
create policy "bloom-media: classroom teacher read consented" on storage.objects
  for select to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'classroom'
         and public.teacher_sees_folder((storage.foldername(name))[2], (storage.foldername(name))[3]));

-- ───────────── function privileges ─────────────
-- Supabase's default privileges grant EXECUTE on new public functions to anon explicitly, so revoke by
-- name. These helpers are only used by policies "to authenticated"; anon never needs them.
revoke all on function public.is_teacher() from public, anon;
revoke all on function public.is_teacher_of(uuid) from public, anon;
revoke all on function public.teacher_sees_child(uuid, text) from public, anon;
revoke all on function public.teacher_reads_tracing(uuid, text) from public, anon;
revoke all on function public.parent_in_classroom(text) from public, anon;
revoke all on function public.teacher_sees_folder(text, text) from public, anon;
revoke all on function public.classroom_students_stamp() from public, anon, authenticated;
grant execute on function public.is_teacher(), public.is_teacher_of(uuid), public.teacher_sees_child(uuid, text),
  public.teacher_reads_tracing(uuid, text), public.parent_in_classroom(text), public.teacher_sees_folder(text, text) to authenticated;
