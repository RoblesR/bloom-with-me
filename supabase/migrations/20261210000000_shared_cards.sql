-- Shared cards library: cards the Bloom creator (Ricardo) publishes for EVERY family.
--   * public.app_creators  : who may create / edit / publish / delete shared cards (seeded with the creator account).
--   * public.shared_cards  : word (EN), Spanish name, definition, category, media paths, published flag, timestamps.
--   * storage "bloom-shared": photos, celebration animations and real sign clips for shared cards.
-- Only creators can write (RLS + storage RLS). Any signed-in user can read PUBLISHED cards and their media.
-- Signed-out visitors (anon) get nothing.

-- ───────────────────────── creators ─────────────────────────
create table if not exists public.app_creators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.app_creators enable row level security;
revoke all on public.app_creators from anon, authenticated;
grant select on public.app_creators to authenticated;
drop policy if exists "app_creators: read own row" on public.app_creators;
create policy "app_creators: read own row" on public.app_creators
  for select to authenticated using (user_id = (select auth.uid()));

-- The creator account (matched case-insensitively). Re-running is harmless; no user is created here.
insert into public.app_creators (user_id, email)
select id, lower(email) from auth.users where lower(email) = 'sr.rich52@gmail.com'
on conflict (user_id) do nothing;

-- Is the caller a creator? Security definer in the non-exposed private schema, checks auth.uid() only.
create or replace function private.is_app_creator()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_creators c where c.user_id = (select auth.uid()));
$$;
revoke all on function private.is_app_creator() from public, anon, authenticated;
grant execute on function private.is_app_creator() to authenticated;

-- ───────────────────────── shared_cards ─────────────────────────
create table if not exists public.shared_cards (
  id uuid primary key default gen_random_uuid(),
  word text not null check (char_length(word) between 1 and 24 and word ~ '^[A-Z]+( [A-Z]+)*$'),
  es text check (es is null or char_length(es) between 1 and 60),
  definition text check (definition is null or char_length(definition) <= 400),
  category text not null default 'other' check (category in ('fruits', 'vegetables', 'home', 'fast', 'candy', 'other')),
  photo_path text check (photo_path is null or photo_path like 'cards/%'),
  animation_path text check (animation_path is null or animation_path like 'cards/%'),
  animation_type text,
  -- Optional REAL sign clip (never generated). Plays only with a signer name and a license/release, and once verified.
  sign_clip_path text check (sign_clip_path is null or sign_clip_path like 'cards/%'),
  sign_signer text,
  sign_license text,
  sign_verified boolean not null default false,
  published boolean not null default false,
  published_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shared_cards_word_key unique (word),
  constraint shared_cards_sign_needs_release check (sign_clip_path is null or (sign_signer is not null and sign_license is not null))
);
create index if not exists shared_cards_published on public.shared_cards (category, word) where published;
create index if not exists shared_cards_created_by on public.shared_cards (created_by);
alter table public.shared_cards enable row level security;

revoke all on public.shared_cards from anon, authenticated;
grant select, insert, update, delete on public.shared_cards to authenticated;

drop policy if exists "shared_cards: read published (creators read all)" on public.shared_cards;
create policy "shared_cards: read published (creators read all)" on public.shared_cards
  for select to authenticated using (published or (select private.is_app_creator()));
drop policy if exists "shared_cards: creators insert" on public.shared_cards;
create policy "shared_cards: creators insert" on public.shared_cards
  for insert to authenticated with check ((select private.is_app_creator()));
drop policy if exists "shared_cards: creators update" on public.shared_cards;
create policy "shared_cards: creators update" on public.shared_cards
  for update to authenticated using ((select private.is_app_creator())) with check ((select private.is_app_creator()));
drop policy if exists "shared_cards: creators delete" on public.shared_cards;
create policy "shared_cards: creators delete" on public.shared_cards
  for delete to authenticated using ((select private.is_app_creator()));

-- Keep updated_at / published_at honest.
create or replace function private.shared_cards_touch()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  if new.published and (tg_op = 'INSERT' or not old.published) then new.published_at := now(); end if;
  if not new.published then new.published_at := null; end if;
  return new;
end;
$$;
revoke all on function private.shared_cards_touch() from public, anon, authenticated;
drop trigger if exists shared_cards_touch on public.shared_cards;
create trigger shared_cards_touch before insert or update on public.shared_cards
  for each row execute function private.shared_cards_touch();

-- ───────────────────────── storage: bloom-shared ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bloom-shared', 'bloom-shared', false, 26214400,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bloom-shared: signed-in read" on storage.objects;
create policy "bloom-shared: signed-in read" on storage.objects
  for select to authenticated using (bucket_id = 'bloom-shared');
drop policy if exists "bloom-shared: creators insert" on storage.objects;
create policy "bloom-shared: creators insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'bloom-shared' and (select private.is_app_creator()));
drop policy if exists "bloom-shared: creators update" on storage.objects;
create policy "bloom-shared: creators update" on storage.objects
  for update to authenticated using (bucket_id = 'bloom-shared' and (select private.is_app_creator()))
  with check (bucket_id = 'bloom-shared' and (select private.is_app_creator()));
drop policy if exists "bloom-shared: creators delete" on storage.objects;
create policy "bloom-shared: creators delete" on storage.objects
  for delete to authenticated using (bucket_id = 'bloom-shared' and (select private.is_app_creator()));
