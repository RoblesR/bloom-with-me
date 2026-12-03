-- Rolled-back test of anonymous limits, unlock codes, grants and the service-role replace path.
begin;
-- a clip to unlock (inserted by the service role, like submit-clip does)
set local role service_role;
insert into public.org_kv (key, value, deleted, updated_at) values ('clip:ZZCODE', '{"verified":false}', false, now());
do $$ begin
  if not (select locked from public.org_kv where key = 'clip:ZZCODE') then raise exception 'FAIL: service insert not locked'; end if;
end $$;
reset role;

-- anonymous users: no insert, update or delete, and no access to the code functions or tables
set local role anon;
do $$ begin
  begin insert into public.org_kv (key, value, updated_at) values ('clip:ZZANON', '{}', now()); raise exception 'FAIL: anon insert';
  exception when insufficient_privilege then null; end;
  declare n int; begin
    update public.org_kv set value = '{}' where key = 'clip:ZZCODE'; get diagnostics n = row_count;
    if n > 0 then raise exception 'FAIL: anon update'; end if;
  exception when insufficient_privilege then null; end;
  declare n int; begin
    delete from public.org_kv where key = 'clip:ZZCODE'; get diagnostics n = row_count;
    if n > 0 then raise exception 'FAIL: anon delete'; end if;
  exception when insufficient_privilege then null; end;
  if (select value from public.org_kv where key = 'clip:ZZCODE') <> '{"verified":false}'::jsonb then raise exception 'FAIL: anon changed the clip'; end if;
  begin perform public.clip_code_issue('clip:ZZCODE', 'a@b.co', 'ABCD2345', 'pep', null); raise exception 'FAIL: anon issued a code';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.clip_unlock_codes; raise exception 'FAIL: anon read codes';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.clip_contributions; raise exception 'FAIL: anon read contributor emails';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- the code service
set local role service_role;
do $$
declare r jsonb; ok boolean; i int;
begin
  perform public.clip_code_issue('clip:ZZCODE', 'Maria@Example.com', 'ABCD2345', 'pep', null);
  -- wrong email / wrong code count as wrong tries
  r := public.clip_code_redeem('clip:ZZCODE', 'other@example.com', 'ABCD2345', 'pep', 'g1');
  if r->>'reason' <> 'none' then raise exception 'FAIL: wrong email %', r; end if;
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'WRONG123', 'pep', 'g1');
  if r->>'reason' <> 'wrong' or (r->>'attempts_left')::int <> 4 then raise exception 'FAIL: first wrong try %', r; end if;
  -- another clip's code does not work here
  r := public.clip_code_redeem('clip:OTHER', 'maria@example.com', 'ABCD2345', 'pep', 'g1');
  if r->>'ok' = 'true' then raise exception 'FAIL: code worked for another clip'; end if;
  -- right code (case-insensitive), then single use
  r := public.clip_code_redeem('clip:ZZCODE', 'MARIA@example.com', 'abcd2345', 'pep', 'grant-one');
  if r->>'ok' <> 'true' then raise exception 'FAIL: good code refused %', r; end if;
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'ABCD2345', 'pep', 'grant-two');
  if r->>'reason' <> 'used' then raise exception 'FAIL: reuse %', r; end if;
  -- grant: valid once for that clip and email only
  if public.clip_grant_valid('clip:ZZCODE', 'other@example.com', 'grant-one', 'pep') then raise exception 'FAIL: grant for wrong email'; end if;
  if public.clip_grant_valid('clip:OTHER', 'maria@example.com', 'grant-one', 'pep') then raise exception 'FAIL: grant for wrong clip'; end if;
  if not public.clip_grant_valid('clip:ZZCODE', 'maria@example.com', 'grant-one', 'pep') then raise exception 'FAIL: grant not valid'; end if;
  -- the server replaces the locked clip; it stays locked
  update public.org_kv set value = '{"verified":false,"v":2}', updated_at = now() + interval '1 minute' where key = 'clip:ZZCODE';
  if not (select locked from public.org_kv where key = 'clip:ZZCODE') then raise exception 'FAIL: not re-locked after replace'; end if;
  if not public.clip_grant_consume('clip:ZZCODE', 'maria@example.com', 'grant-one', 'pep') then raise exception 'FAIL: grant not consumed'; end if;
  if public.clip_grant_consume('clip:ZZCODE', 'maria@example.com', 'grant-one', 'pep') then raise exception 'FAIL: grant reusable'; end if;
  if public.clip_grant_valid('clip:ZZCODE', 'maria@example.com', 'grant-one', 'pep') then raise exception 'FAIL: used grant still valid'; end if;

  -- expired
  perform public.clip_code_issue('clip:ZZCODE', 'maria@example.com', 'EXPIRED9', 'pep', null);
  update public.clip_unlock_codes set expires_at = now() - interval '1 minute' where email = 'maria@example.com' and used_at is null and expires_at > now();
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'EXPIRED9', 'pep', 'g3');
  if r->>'reason' <> 'expired' then raise exception 'FAIL: expired %', r; end if;

  -- attempt limit: 5 wrong tries kill even the right code
  perform public.clip_code_issue('clip:ZZCODE', 'maria@example.com', 'LIMIT777', 'pep', null);
  for i in 1..4 loop
    r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'NOPE0000', 'pep', 'g4');
    if r->>'reason' <> 'wrong' then raise exception 'FAIL: try % %', i, r; end if;
  end loop;
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'NOPE0000', 'pep', 'g4');
  if r->>'reason' <> 'too_many' then raise exception 'FAIL: fifth wrong try %', r; end if;
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'LIMIT777', 'pep', 'g5');
  if r->>'reason' <> 'too_many' then raise exception 'FAIL: right code after lockout %', r; end if;

  -- a new code replaces older unused ones
  perform public.clip_code_issue('clip:ZZCODE', 'maria@example.com', 'FIRST111', 'pep', null);
  perform public.clip_code_issue('clip:ZZCODE', 'maria@example.com', 'SECOND22', 'pep', null);
  r := public.clip_code_redeem('clip:ZZCODE', 'maria@example.com', 'FIRST111', 'pep', 'g6');
  if r->>'ok' = 'true' then raise exception 'FAIL: superseded code worked'; end if;

  -- rate limit: 3 per ip allowed, the 4th refused
  for i in 1..3 loop
    if not public.clip_rate_hit('zz', 'iphash', 'emailhash', 3, 10, interval '1 hour', interval '1 day') then raise exception 'FAIL: rate hit % refused', i; end if;
  end loop;
  if public.clip_rate_hit('zz', 'iphash', 'emailhash', 3, 10, interval '1 hour', interval '1 day') then raise exception 'FAIL: rate limit not enforced'; end if;
  if public.clip_rate_hit('zz', 'iphash2', 'emailhash', 5, 3, interval '1 hour', interval '1 day') then raise exception 'FAIL: email rate limit not enforced'; end if;
end $$;
reset role;
rollback;
select (select count(*) from public.org_kv where key like 'clip:ZZ%') as leftover_clips,
       (select count(*) from public.clip_unlock_codes) as codes,
       (select count(*) from public.clip_rate_log) as rate_rows,
       (select count(*) from public.admins) as admins;
