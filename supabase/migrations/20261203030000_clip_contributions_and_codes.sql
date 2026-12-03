-- Anonymous contributions, contributor records and one-time unlock codes for locked sign clips.
--
--  * Anonymous visitors NEVER write to org_kv directly (no anon insert/update/delete policy exists).
--    They go through the submit-clip Edge Function, which runs server side with the service role, caps
--    file size/type, rate limits, and always writes locked=true, verified=false.
--  * The contributor's email lives in clip_contributions (admins only). It is never in the public clip row.
--  * Unlock codes: only a salted hash is stored, with the clip key, the contributor email, a 24h expiry,
--    single use and an attempt limit. All the logic is in SQL functions only the service role can run.
--  * Nothing here sends email. The admin opens a mailto: link on their own phone and presses Send.
-- Idempotent.

-- 1) Who made each clip (admins read; written by trigger / Edge Function).
create table if not exists public.clip_contributions (
  key text primary key,
  contributor_name text,
  contributor_email text,
  user_id uuid references auth.users (id) on delete set null,
  via text not null default 'signer' check (via in ('signer', 'admin', 'anonymous')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clip_contributions_user on public.clip_contributions (user_id);
alter table public.clip_contributions enable row level security;
drop policy if exists "clip_contributions: admins read" on public.clip_contributions;
create policy "clip_contributions: admins read" on public.clip_contributions
  for select to authenticated using ((select public.is_admin()));
revoke all on public.clip_contributions from anon, authenticated;
grant select on public.clip_contributions to authenticated;

-- Remember who inserted a clip when a signer/admin saves it from the app.
create or replace function private.org_clip_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.key like 'clip:%' and (select auth.uid()) is not null then
    insert into public.clip_contributions (key, user_id, contributor_email, contributor_name, via)
    select new.key, u.id, lower(u.email), coalesce(sa.display_name, u.raw_user_meta_data->>'display_name'),
           case when exists (select 1 from public.signer_accounts s where s.user_id = u.id) then 'signer' else 'admin' end
    from auth.users u left join public.signer_accounts sa on sa.user_id = u.id
    where u.id = (select auth.uid())
    on conflict (key) do update
      set user_id = excluded.user_id, contributor_email = excluded.contributor_email,
          contributor_name = excluded.contributor_name, via = excluded.via, updated_at = now();
  end if;
  return null;
end;
$$;
revoke all on function private.org_clip_owner() from public, anon, authenticated;
drop trigger if exists org_clip_owner on public.org_kv;
create trigger org_clip_owner after insert on public.org_kv
  for each row execute function private.org_clip_owner();

-- 2) The lock trigger now lets the SERVER (service role, i.e. our Edge Functions) write after it has
--    verified an unlock grant. Browsers can never act as service_role.
create or replace function private.org_clip_lock()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.key like 'clip:%' and old.locked and current_user <> 'service_role' then
      if not private.is_clip_unlocker() then
        raise exception 'clip_locked: only the Bloom admin can change a locked sign clip' using errcode = '42501';
      end if;
    end if;
    return old;
  end if;
  if new.key like 'clip:%' then
    if tg_op = 'UPDATE' and old.locked and current_user <> 'service_role' then
      if not private.is_clip_unlocker() then
        raise exception 'clip_locked: only the Bloom admin can change a locked sign clip' using errcode = '42501';
      end if;
    end if;
    new.locked := true;
  end if;
  return new;
end;
$$;

-- 3) Unlock codes and the abuse-limit log: service role only (RLS on, no policies, no grants).
create table if not exists public.clip_unlock_codes (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  email text not null,
  code_hash text not null,
  salt text not null,
  issued_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  attempts integer not null default 0,
  grant_hash text,
  grant_expires_at timestamptz,
  grant_used_at timestamptz
);
create index if not exists clip_unlock_codes_key_email on public.clip_unlock_codes (key, email);
create index if not exists clip_unlock_codes_issued_by on public.clip_unlock_codes (issued_by);
alter table public.clip_unlock_codes enable row level security;
revoke all on public.clip_unlock_codes from anon, authenticated;

create table if not exists public.clip_rate_log (
  id bigint generated always as identity primary key,
  kind text not null,
  ip_hash text not null,
  email_hash text,
  created_at timestamptz not null default now()
);
create index if not exists clip_rate_log_ip on public.clip_rate_log (kind, ip_hash, created_at);
create index if not exists clip_rate_log_email on public.clip_rate_log (kind, email_hash, created_at);
alter table public.clip_rate_log enable row level security;
revoke all on public.clip_rate_log from anon, authenticated;

-- 4) Functions (run by the Edge Functions with the service role only).
create or replace function public.clip_rate_hit(p_kind text, p_ip_hash text, p_email_hash text, p_ip_limit int, p_email_limit int, p_ip_window interval, p_email_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.clip_rate_log where created_at < now() - interval '2 days';
  select count(*) into n from public.clip_rate_log where kind = p_kind and ip_hash = p_ip_hash and created_at > now() - p_ip_window;
  if n >= p_ip_limit then return false; end if;
  if p_email_hash is not null then
    select count(*) into n from public.clip_rate_log where kind = p_kind and email_hash = p_email_hash and created_at > now() - p_email_window;
    if n >= p_email_limit then return false; end if;
  end if;
  insert into public.clip_rate_log (kind, ip_hash, email_hash) values (p_kind, p_ip_hash, p_email_hash);
  return true;
end;
$$;

create or replace function private.clip_hash(p_pepper text, p_salt text, p_key text, p_email text, p_secret text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_pepper || '|' || p_salt || '|' || p_key || '|' || p_email || '|' || upper(p_secret), 'UTF8')), 'hex')
$$;
revoke all on function private.clip_hash(text, text, text, text, text) from public, anon, authenticated;

-- Admin-issued code for ONE clip and ONE email. Earlier unused codes for that clip+email stop working.
create or replace function public.clip_code_issue(p_key text, p_email text, p_code text, p_pepper text, p_issuer uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email)); v_salt text := replace(gen_random_uuid()::text, '-', ''); v_exp timestamptz := now() + interval '24 hours';
begin
  if p_key not like 'clip:%' or not exists (select 1 from public.org_kv where key = p_key and not deleted) then
    raise exception 'no_such_clip' using errcode = 'P0002';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'bad_email' using errcode = '22023'; end if;
  update public.clip_unlock_codes set expires_at = now()
    where key = p_key and email = v_email and used_at is null and expires_at > now();
  insert into public.clip_unlock_codes (key, email, code_hash, salt, issued_by, expires_at)
    values (p_key, v_email, private.clip_hash(p_pepper, v_salt, p_key, v_email, p_code), v_salt, p_issuer, v_exp);
  return v_exp;
end;
$$;

-- Redeem: checks hash, expiry, unused, clip and email match; 5 wrong tries kills the code. On success the
-- code is marked used and a 30 minute, single-use replacement grant (stored hashed) is attached.
create or replace function public.clip_code_redeem(p_key text, p_email text, p_code text, p_pepper text, p_grant text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.clip_unlock_codes; v_email text := lower(trim(p_email)); left_n int;
begin
  select * into r from public.clip_unlock_codes c
    where c.key = p_key and c.email = v_email
      and c.code_hash = private.clip_hash(p_pepper, c.salt, p_key, v_email, p_code)
    order by c.created_at desc limit 1;
  if found then
    if r.used_at is not null then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
    if r.expires_at <= now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
    if r.attempts >= 5 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
    update public.clip_unlock_codes
      set used_at = now(),
          grant_hash = private.clip_hash(p_pepper, r.salt, p_key, v_email, p_grant),
          grant_expires_at = now() + interval '30 minutes'
      where id = r.id;
    return jsonb_build_object('ok', true);
  end if;
  -- wrong code: count it against every live code for this clip and email
  update public.clip_unlock_codes set attempts = attempts + 1
    where key = p_key and email = v_email and used_at is null and expires_at > now();
  select coalesce(min(5 - attempts), -1) into left_n from public.clip_unlock_codes
    where key = p_key and email = v_email and used_at is null and expires_at > now();
  if left_n = -1 then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if left_n <= 0 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
  return jsonb_build_object('ok', false, 'reason', 'wrong', 'attempts_left', left_n);
end;
$$;

create or replace function public.clip_grant_valid(p_key text, p_email text, p_grant text, p_pepper text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clip_unlock_codes c
    where c.key = p_key and c.email = lower(trim(p_email)) and c.grant_used_at is null and c.grant_expires_at > now()
      and c.grant_hash = private.clip_hash(p_pepper, c.salt, p_key, lower(trim(p_email)), p_grant))
$$;

create or replace function public.clip_grant_consume(p_key text, p_email text, p_grant text, p_pepper text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.clip_unlock_codes c set grant_used_at = now()
    where c.key = p_key and c.email = lower(trim(p_email)) and c.grant_used_at is null and c.grant_expires_at > now()
      and c.grant_hash = private.clip_hash(p_pepper, c.salt, p_key, lower(trim(p_email)), p_grant);
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.clip_rate_hit(text, text, text, int, int, interval, interval) from public, anon, authenticated;
revoke all on function public.clip_code_issue(text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.clip_code_redeem(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.clip_grant_valid(text, text, text, text) from public, anon, authenticated;
revoke all on function public.clip_grant_consume(text, text, text, text) from public, anon, authenticated;
grant execute on function public.clip_rate_hit(text, text, text, int, int, interval, interval) to service_role;
grant execute on function public.clip_code_issue(text, text, text, text, uuid) to service_role;
grant execute on function public.clip_code_redeem(text, text, text, text, text) to service_role;
grant execute on function public.clip_grant_valid(text, text, text, text) to service_role;
grant execute on function public.clip_grant_consume(text, text, text, text) to service_role;
