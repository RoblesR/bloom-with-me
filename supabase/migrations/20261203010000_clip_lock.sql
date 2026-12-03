-- Sign clips lock when saved. A locked clip can be replaced, edited or deleted only by an admin
-- who is also a "clip unlocker" (admins.clip_unlocker). Today that is Ricardo's account only; a
-- future admin does NOT get this power unless the owner sets clip_unlocker for them in the SQL editor.
--
-- Clips live in public.org_kv under keys "clip:*" (synced from the app by kv_put). The trigger below
-- runs on every write path (kv_put, direct inserts/updates/deletes), so the app cannot skip it.
-- Idempotent: safe to run more than once.

alter table public.admins add column if not exists clip_unlocker boolean not null default false;
alter table public.org_kv add column if not exists locked boolean not null default false;

-- Ricardo's account is the one that qualifies (looked up by email once, here; the check itself is the admins table).
update public.admins set clip_unlocker = true
where user_id in (select id from auth.users where lower(email) = 'sr.rich52@gmail.com');

-- Clips saved before this migration lock now (before the trigger exists, so this backfill is not blocked).
update public.org_kv set locked = true where key like 'clip:%' and not locked;

create or replace function private.is_clip_unlocker()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()) and clip_unlocker)
$$;
revoke all on function private.is_clip_unlocker() from public, anon;
grant execute on function private.is_clip_unlocker() to authenticated;

create or replace function private.org_clip_lock()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.key like 'clip:%' and old.locked and not private.is_clip_unlocker() then
      raise exception 'clip_locked: only the Bloom admin can change a locked sign clip' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.key like 'clip:%' then
    if tg_op = 'UPDATE' and old.locked and not private.is_clip_unlocker() then
      raise exception 'clip_locked: only the Bloom admin can change a locked sign clip' using errcode = '42501';
    end if;
    new.locked := true; -- every saved clip locks, whoever saved it
  end if;
  return new;
end;
$$;

drop trigger if exists org_clip_lock on public.org_kv;
create trigger org_clip_lock before insert or update or delete on public.org_kv
  for each row execute function private.org_clip_lock();
