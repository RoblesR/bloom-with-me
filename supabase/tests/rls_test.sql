-- RLS checks for the Bloom migration. Run with scripts/test-rls.sh against a scratch Postgres.
-- Parent A = 1111…, Parent B = 2222…, Admin = 3333…
\set ON_ERROR_STOP 1
insert into public.admins (user_id) values ('33333333-3333-3333-3333-333333333333');

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'ok: %', msg; end $$;

-- Parent A writes family data
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.check(public.kv_put('family', 'children:A', '[{"name":"Jayden","sex":"boy"}]', false, '2026-11-30T10:00:00Z'), 'A can write own family row');
select pg_temp.check(not public.kv_put('family', 'children:A', '[{"name":"OLD"}]', false, '2026-11-30T09:00:00Z'), 'older write is rejected (last-write-wins)');
select pg_temp.check((select value->0->>'name' from public.family_kv where key = 'children:A') = 'Jayden', 'newer value kept');
select pg_temp.check(public.kv_put('family', 'children:A', '[{"name":"Jayden","sex":"boy"},{"name":"Eva","sex":"girl"}]', false, '2026-11-30T11:00:00Z'), 'newer write lands');
insert into storage.objects (bucket_id, name) values ('bloom-media', 'family/11111111-1111-1111-1111-111111111111/abc.jpg');
select pg_temp.check(true, 'A can upload to own folder');
reset role;

-- Parent B cannot see or touch A's data
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'B sees none of A''s family rows');
select pg_temp.check((select count(*) from storage.objects) = 0, 'B sees none of A''s files');
do $$ begin
  insert into public.family_kv (parent_id, key, value, updated_at) values ('11111111-1111-1111-1111-111111111111', 'x', '1', now());
  raise exception 'FAIL: B wrote into A''s family';
exception when insufficient_privilege then raise notice 'ok: B cannot write into A''s family'; end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('bloom-media', 'family/11111111-1111-1111-1111-111111111111/evil.jpg');
  raise exception 'FAIL: B uploaded into A''s folder';
exception when insufficient_privilege then raise notice 'ok: B cannot upload into A''s folder'; end $$;
update public.family_kv set value = '"hacked"';
select pg_temp.check(true, 'B update affects nothing (checked below)');
select pg_temp.check(public.kv_put('family', 'children:A', '"B data"', false, '2030-01-01T00:00:00Z'), 'B writing the same key creates B''s own row');
select pg_temp.check(not public.is_admin(), 'B is not an admin');
do $$ begin
  perform public.kv_put('org', 'signers', '[]', false, now());
  raise exception 'FAIL: non-admin wrote org data';
exception when insufficient_privilege then raise notice 'ok: non-admin cannot write org data'; end $$;
do $$ begin
  insert into public.admins (user_id) values ('22222222-2222-2222-2222-222222222222');
  raise exception 'FAIL: B made themself admin';
exception when insufficient_privilege then raise notice 'ok: B cannot make themself admin'; end $$;
reset role;
select pg_temp.check((select value->1->>'name' from public.family_kv where parent_id = '11111111-1111-1111-1111-111111111111' and key = 'children:A') = 'Eva', 'A''s data untouched by B');

-- Admin writes org data
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.check(public.is_admin(), 'admin is admin');
select pg_temp.check(public.kv_put('org', 'signers', '[{"name":"Maria","hourlyRate":140}]', false, now()), 'admin writes private org key');
select pg_temp.check(public.kv_put('org', 'signer-payouts', '[{"hours":1}]', false, now()), 'admin writes payouts');
select pg_temp.check(public.kv_put('org', 'public:signers', '[{"name":"Maria"}]', false, now()), 'admin writes public snapshot');
select pg_temp.check(public.kv_put('org', 'clip:HUNGRY', '{"gloss":"HUNGRY"}', false, now()), 'admin writes sign clip');
insert into storage.objects (bucket_id, name) values ('bloom-media', 'org/public/clip.mp4'), ('bloom-media', 'org/private/session.mp4');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'admin cannot read families'' data');
reset role;

-- Parent A sees public org content only
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.check((select array_agg(key order by key) from public.org_kv) = array['clip:HUNGRY', 'public:signers'], 'parent reads only public org keys (no pay data)');
select pg_temp.check((select array_agg(name order by name) from storage.objects) = array['family/11111111-1111-1111-1111-111111111111/abc.jpg', 'org/public/clip.mp4'], 'parent sees own files + public org files only');
reset role;

-- Anonymous visitor ("Meet our signers")
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.org_kv) = 2, 'anon reads public org keys');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'anon reads no family data');
select pg_temp.check((select array_agg(name) from storage.objects) = array['org/public/clip.mp4'], 'anon sees public org files only');
reset role;
\echo ALL RLS CHECKS PASSED
