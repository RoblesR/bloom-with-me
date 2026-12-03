begin;
select set_config('request.jwt.claim.sub', '2b657994-8508-4fe7-a118-2c1fe298ee7c', true);
set local role authenticated;
select public.kv_put('org', 'clip:ZZTEST', '{"v":1}', false, now());
select key, locked from public.org_kv where key = 'clip:ZZTEST';
select public.kv_put('org', 'clip:ZZTEST', '{"v":2}', false, now() + interval '1 minute') as unlocker_replace;
select value from public.org_kv where key = 'clip:ZZTEST';
reset role;
update public.admins set clip_unlocker = false where user_id = '2b657994-8508-4fe7-a118-2c1fe298ee7c';
set local role authenticated;
do $$ begin
  begin
    perform public.kv_put('org', 'clip:ZZTEST', '{"v":3}', false, now() + interval '2 minutes');
    raise exception 'FAIL: non-unlocker admin replaced a locked clip';
  exception when insufficient_privilege then raise notice 'ok: non-unlocker blocked on replace'; end;
  begin
    delete from public.org_kv where key = 'clip:ZZTEST';
    raise exception 'FAIL: non-unlocker deleted a locked clip';
  exception when insufficient_privilege then raise notice 'ok: non-unlocker blocked on delete'; end;
end $$;
select public.kv_put('org', 'clip:ZZNEW', '{"v":1}', false, now()) as non_unlocker_can_create_new;
select key, locked from public.org_kv where key like 'clip:ZZ%' order by key;
rollback;
