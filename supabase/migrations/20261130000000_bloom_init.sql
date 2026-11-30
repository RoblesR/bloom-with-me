-- Bloom With Me: initial schema for Supabase.
-- Safe to run once in the Supabase SQL editor, or with `supabase db push`.
--
-- Model (kept deliberately simple):
--   parents    one row per signed-in grown-up (id = auth.uid()).
--   admins     Bloom staff allowed to manage signers, payouts and the sign library.
--   family_kv  a family's synced data as key/value rows (child profiles, phrases, confusion
--              events, tracing progress, parent photos). parent_id = auth.uid(), RLS on.
--   org_kv     Bloom-wide content (featured signers, sign clips, payouts). Public snapshot
--              keys are readable by everyone; everything else is admin-only. Writes: admins only.
--   kv_put()   last-write-wins upsert: a write only lands if its updated_at is newer.
--   Storage bucket "bloom-media": family/<uid>/... (owner only), org/public/... (read: anyone),
--              org/private/... (admins only).
--
-- Kids' privacy: no child email or account. A child is a name, an optional photo and a
-- restroom-sign choice inside the parent's own rows.

-- ───────────────────────── parents ─────────────────────────
create table if not exists public.parents (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.parents enable row level security;

drop policy if exists "parents: own row" on public.parents;
create policy "parents: own row" on public.parents
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ───────────────────────── admins ─────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- A signed-in user may see only whether THEY are an admin. There are no insert/update/delete
-- policies: admins are added by the owner in the SQL editor (see docs/SUPABASE_SETUP.md).
drop policy if exists "admins: read own row" on public.admins;
create policy "admins: read own row" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ───────────────────────── family_kv ─────────────────────────
create table if not exists public.family_kv (
  parent_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 300),
  value jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  primary key (parent_id, key)
);
alter table public.family_kv enable row level security;

drop policy if exists "family_kv: select own" on public.family_kv;
create policy "family_kv: select own" on public.family_kv
  for select to authenticated using (parent_id = (select auth.uid()));
drop policy if exists "family_kv: insert own" on public.family_kv;
create policy "family_kv: insert own" on public.family_kv
  for insert to authenticated with check (parent_id = (select auth.uid()));
drop policy if exists "family_kv: update own" on public.family_kv;
create policy "family_kv: update own" on public.family_kv
  for update to authenticated using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));
drop policy if exists "family_kv: delete own" on public.family_kv;
create policy "family_kv: delete own" on public.family_kv
  for delete to authenticated using (parent_id = (select auth.uid()));

-- ───────────────────────── org_kv ─────────────────────────
create table if not exists public.org_kv (
  key text primary key check (char_length(key) between 1 and 300),
  value jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);
alter table public.org_kv enable row level security;

-- Public keys: "public:*" snapshots (featured signers without pay data) and "clip:*" sign clips.
create or replace function public.org_key_is_public(k text)
returns boolean language sql immutable as $$
  select k like 'public:%' or k like 'clip:%';
$$;

drop policy if exists "org_kv: read public or admin" on public.org_kv;
create policy "org_kv: read public or admin" on public.org_kv
  for select to anon, authenticated
  using (public.org_key_is_public(key) or public.is_admin());
drop policy if exists "org_kv: admins insert" on public.org_kv;
create policy "org_kv: admins insert" on public.org_kv
  for insert to authenticated with check (public.is_admin());
drop policy if exists "org_kv: admins update" on public.org_kv;
create policy "org_kv: admins update" on public.org_kv
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "org_kv: admins delete" on public.org_kv;
create policy "org_kv: admins delete" on public.org_kv
  for delete to authenticated using (public.is_admin());

-- ───────────────────────── last-write-wins put ─────────────────────────
-- SECURITY INVOKER: runs as the caller, so the RLS policies above still apply.
-- Returns true if the write landed, false if the server already had a newer version.
create or replace function public.kv_put(
  p_scope text, p_key text, p_value jsonb, p_deleted boolean, p_updated_at timestamptz
) returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  n integer;
begin
  if p_scope = 'family' then
    insert into public.family_kv as t (parent_id, key, value, deleted, updated_at)
    values (auth.uid(), p_key, p_value, p_deleted, p_updated_at)
    on conflict (parent_id, key) do update
      set value = excluded.value, deleted = excluded.deleted, updated_at = excluded.updated_at
      where t.updated_at < excluded.updated_at;
  elsif p_scope = 'org' then
    insert into public.org_kv as t (key, value, deleted, updated_at, updated_by)
    values (p_key, p_value, p_deleted, p_updated_at, auth.uid())
    on conflict (key) do update
      set value = excluded.value, deleted = excluded.deleted, updated_at = excluded.updated_at, updated_by = excluded.updated_by
      where t.updated_at < excluded.updated_at;
  else
    raise exception 'unknown scope %', p_scope;
  end if;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.kv_put(text, text, jsonb, boolean, timestamptz) from public, anon; -- Supabase grants anon EXECUTE explicitly, so revoke it by name
grant execute on function public.kv_put(text, text, jsonb, boolean, timestamptz) to authenticated;

-- ───────────────────────── storage ─────────────────────────
insert into storage.buckets (id, name, public)
values ('bloom-media', 'bloom-media', false)
on conflict (id) do nothing;

-- family/<uid>/... : only that parent
drop policy if exists "bloom-media: family read own" on storage.objects;
create policy "bloom-media: family read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'family' and (storage.foldername(name))[2] = (select auth.uid())::text);
drop policy if exists "bloom-media: family write own" on storage.objects;
create policy "bloom-media: family write own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'family' and (storage.foldername(name))[2] = (select auth.uid())::text);
drop policy if exists "bloom-media: family update own" on storage.objects;
create policy "bloom-media: family update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'family' and (storage.foldername(name))[2] = (select auth.uid())::text);
drop policy if exists "bloom-media: family delete own" on storage.objects;
create policy "bloom-media: family delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'family' and (storage.foldername(name))[2] = (select auth.uid())::text);

-- org/public/... : anyone can read (published signer photos, sign clips); admins write
drop policy if exists "bloom-media: org public read" on storage.objects;
create policy "bloom-media: org public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and (storage.foldername(name))[2] = 'public');

-- org/private/... : admins only (e.g. session videos of signers whose release isn't signed yet)
drop policy if exists "bloom-media: org private read" on storage.objects;
create policy "bloom-media: org private read" on storage.objects
  for select to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and (storage.foldername(name))[2] = 'private' and public.is_admin());

drop policy if exists "bloom-media: org admin write" on storage.objects;
create policy "bloom-media: org admin write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and public.is_admin());
drop policy if exists "bloom-media: org admin update" on storage.objects;
create policy "bloom-media: org admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and public.is_admin());
drop policy if exists "bloom-media: org admin delete" on storage.objects;
create policy "bloom-media: org admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and public.is_admin());
