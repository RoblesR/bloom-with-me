-- Signer accounts: email + password logins for the people who record sign clips.
-- They are separate from admins. Created only by the create-signer Edge Function (server side, after it
-- checks the caller is in public.admins), never by the browser.
--
--   * Signers and admins can INSERT clips (org_kv keys "clip:*"). Nobody else can.
--   * Signers can never update or delete a clip (every saved clip is locked by the org_clip_lock trigger).
--   * Only an admin who is a clip unlocker (admins.clip_unlocker, currently Ricardo) can replace, edit
--     or delete a locked clip.
-- Idempotent: safe to run more than once.

create table if not exists public.signer_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text check (char_length(display_name) <= 80),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signer_accounts_created_by on public.signer_accounts (created_by);
alter table public.signer_accounts enable row level security;

drop policy if exists "signer_accounts: read own or admin" on public.signer_accounts;
create policy "signer_accounts: read own or admin" on public.signer_accounts
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "signer_accounts: admins remove" on public.signer_accounts;
create policy "signer_accounts: admins remove" on public.signer_accounts
  for delete to authenticated using ((select public.is_admin()));
-- No insert/update policy: rows are written by the Edge Function with the server-side key.

revoke all on public.signer_accounts from anon;
grant select, delete on public.signer_accounts to authenticated;

create or replace function private.is_signer()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.signer_accounts where user_id = (select auth.uid()))
$$;
revoke all on function private.is_signer() from public, anon;
grant execute on function private.is_signer() to authenticated;

-- Signers (and admins) may add a clip. Updating or deleting stays admin-only (and locked by the trigger).
drop policy if exists "org_kv: admins insert" on public.org_kv;
drop policy if exists "org_kv: admins or signers insert" on public.org_kv;
create policy "org_kv: admins or signers insert" on public.org_kv
  for insert to authenticated
  with check ((select public.is_admin()) or (key like 'clip:%' and (select private.is_signer())));

-- Signers may upload NEW clip videos into the public org folder (never update or delete them).
drop policy if exists "bloom-media: org signer write" on storage.objects;
create policy "bloom-media: org signer write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bloom-media' and (storage.foldername(name))[1] = 'org' and (storage.foldername(name))[2] = 'public' and (select private.is_signer()));
