-- Run in a transaction that rolls back. Uses the admin's id as a stand-in signer after removing admin rights inside the txn.
begin;
delete from public.admins where user_id = '2b657994-8508-4fe7-a118-2c1fe298ee7c';
select set_config('request.jwt.claim.sub', '2b657994-8508-4fe7-a118-2c1fe298ee7c', true);
set local role authenticated;
do $$ begin
  -- not a signer yet: cannot add a clip
  begin
    perform public.kv_put('org', 'clip:ZZS', '{"v":1}', false, now());
    raise exception 'FAIL: a non-signer inserted a clip';
  exception when insufficient_privilege then raise notice 'ok: non-signer blocked'; end;
end $$;
reset role;
insert into public.signer_accounts (user_id, email) values ('2b657994-8508-4fe7-a118-2c1fe298ee7c', 'signer@test.invalid');
set local role authenticated;
do $$ begin
  perform public.kv_put('org', 'clip:ZZS', '{"v":1}', false, now());
  raise notice 'ok: signer inserted a clip';
  if not (select locked from public.org_kv where key = 'clip:ZZS') then raise exception 'FAIL: not locked on insert'; end if;
  begin
    perform public.kv_put('org', 'clip:ZZS', '{"v":2}', false, now() + interval '1 minute');
    raise exception 'FAIL: signer replaced a locked clip';
  exception when insufficient_privilege then raise notice 'ok: signer cannot replace a locked clip'; end;
  begin
    delete from public.org_kv where key = 'clip:ZZS';
    if exists (select 1 from public.org_kv where key = 'clip:ZZS') then raise notice 'ok: signer delete removed nothing'; end if;
  end;
  begin
    perform public.kv_put('org', 'public:ZZ-not-a-clip', '{"v":1}', false, now());
    raise exception 'FAIL: signer wrote a non-clip org key';
  exception when insufficient_privilege then raise notice 'ok: signer cannot write non-clip keys'; end;
end $$;
rollback;
