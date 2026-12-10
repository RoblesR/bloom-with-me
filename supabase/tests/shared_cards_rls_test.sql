-- Shared cards RLS check. Runs as the creator and as another signed-in user, then ALWAYS rolls back
-- (the block ends by raising its result, so nothing it inserted is kept). Expected result:
--   nonCreator_insert=denied(42501); nonCreator_storage_insert=denied; creator_insert_ok; creator_reads=2;
--   creator_update_rows=1; creator_storage_insert=ok; nonCreator_reads(published only)=1;
--   nonCreator_update_rows=0; nonCreator_delete_rows=0; nonCreator_storage_reads=1; anon_read=denied
do $$
declare
  creator uuid := (select user_id from public.app_creators order by created_at limit 1);
  other uuid;
  r text := '';
  n int;
begin
  select id into other from auth.users where id <> creator order by created_at limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated', 'email', 'someone@example.com')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.shared_cards (word, definition, category, published) values ('TESTPEAR', 'x', 'fruits', true);
    r := r || 'nonCreator_insert=ALLOWED(BAD); ';
  exception when insufficient_privilege then r := r || 'nonCreator_insert=denied(' || sqlstate || '); ';
  end;
  begin
    insert into storage.objects (bucket_id, name, owner) values ('bloom-shared', 'cards/test.png', other);
    r := r || 'nonCreator_storage_insert=ALLOWED(BAD); ';
  exception when insufficient_privilege then r := r || 'nonCreator_storage_insert=denied; ';
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', creator, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.shared_cards (word, es, definition, category, published) values ('TESTPEAR', 'pera', 'A test pear.', 'fruits', true);
  insert into public.shared_cards (word, definition, category, published) values ('TESTDRAFT', 'A draft.', 'vegetables', false);
  select count(*) into n from public.shared_cards where word like 'TEST%';
  r := r || 'creator_insert_ok; creator_reads=' || n || '; ';
  update public.shared_cards set definition = 'Edited.' where word = 'TESTPEAR';
  get diagnostics n = row_count; r := r || 'creator_update_rows=' || n || '; ';
  begin
    insert into storage.objects (bucket_id, name, owner) values ('bloom-shared', 'cards/test.png', creator);
    r := r || 'creator_storage_insert=ok; ';
  exception when others then r := r || 'creator_storage_insert=ERR ' || sqlerrm || '; ';
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.shared_cards where word like 'TEST%';
  r := r || 'nonCreator_reads(published only)=' || n || '; ';
  update public.shared_cards set definition = 'hacked' where word = 'TESTPEAR';
  get diagnostics n = row_count; r := r || 'nonCreator_update_rows=' || n || '; ';
  delete from public.shared_cards where word = 'TESTPEAR';
  get diagnostics n = row_count; r := r || 'nonCreator_delete_rows=' || n || '; ';
  select count(*) into n from storage.objects where bucket_id = 'bloom-shared';
  r := r || 'nonCreator_storage_reads=' || n || '; ';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin
    select count(*) into n from public.shared_cards;
    r := r || 'anon_reads=' || n || '(BAD); ';
  exception when insufficient_privilege then r := r || 'anon_read=denied; ';
  end;
  execute 'reset role';
  raise exception 'ROLLBACK_RESULT: %', r;
end $$;
