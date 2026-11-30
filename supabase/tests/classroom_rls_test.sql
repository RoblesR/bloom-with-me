-- RLS checks for classroom mode. Parent A = 1111…, Parent B = 2222…, Admin = 3333…, Teacher T = 4444…, Teacher U = 5555…
\set ON_ERROR_STOP 1
reset role;
insert into auth.users values ('44444444-4444-4444-4444-444444444444','t@school.org'),('55555555-5555-5555-5555-555555555555','u@school.org') on conflict do nothing;
insert into public.admins (user_id) values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'ok: %', msg; end $$;

-- Parent B cannot make themself a teacher; the admin can make T and U teachers
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
do $$ begin
  insert into public.teachers (user_id) values ('22222222-2222-2222-2222-222222222222');
  raise exception 'FAIL: parent made themself a teacher';
exception when insufficient_privilege then raise notice 'ok: parent cannot make themself a teacher'; end $$;
do $$ begin
  insert into public.classrooms (name) values ('Fake class');
  raise exception 'FAIL: non-teacher created a classroom';
exception when insufficient_privilege then raise notice 'ok: non-teacher cannot create a classroom'; end $$;
reset role;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
insert into public.teachers (user_id, display_name) values ('44444444-4444-4444-4444-444444444444', 'Ms. T'), ('55555555-5555-5555-5555-555555555555', 'Mr. U');
select pg_temp.check(true, 'admin adds teachers');
reset role;

-- Teacher T creates a classroom; U creates another
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
insert into public.classrooms (id, name, join_code) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Room 4', 'ROOM04');
select pg_temp.check(public.is_teacher(), 'T is a teacher');
reset role;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
insert into public.classrooms (id, name, join_code) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Room 9', 'ROOM09');
select pg_temp.check((select count(*) from public.classrooms) = 1, 'U sees only own classroom');
reset role;

-- Parent A joins Room 4 with consent for Jayden; Parent B adds Eva WITHOUT consent yet
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.check((select name from public.classroom_by_code('room04')) = 'Room 4', 'parent finds classroom by join code');
select pg_temp.check((select count(*) from public.classrooms) = 0, 'parent cannot list classrooms');
insert into public.classroom_students (classroom_id, child_id, display_name, picture_password, parent_consent, photo_path)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_jayden', 'Jayden', 'dog', true, 'classroom/aaaaaaaa-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111/j.jpg');
select pg_temp.check((select consent_at is not null from public.classroom_students where child_id = 'c_jayden'), 'consent time recorded');
insert into storage.objects (bucket_id, name) values ('bloom-media', 'classroom/aaaaaaaa-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111/j.jpg');
select pg_temp.check(true, 'consented parent uploads classroom photo');
select pg_temp.check(public.kv_put('family', 'tracing:c_jayden:tr_1', '{"kind":"letter","value":"A"}', false, now()), 'A writes Jayden tracing');
select pg_temp.check(public.kv_put('family', 'phrases', '[{"text":"secret"}]', false, now()), 'A writes phrases');
do $$ begin
  insert into public.classroom_students (classroom_id, child_id, parent_id, display_name, parent_consent)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_other', '22222222-2222-2222-2222-222222222222', 'Other', true);
  raise exception 'FAIL: A added a child under B';
exception when insufficient_privilege then raise notice 'ok: parent cannot add a child under another parent'; end $$;
reset role;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
insert into public.classroom_students (classroom_id, child_id, display_name, parent_consent)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_eva', 'Eva', false);
do $$ begin
  insert into storage.objects (bucket_id, name) values ('bloom-media', 'classroom/aaaaaaaa-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/e.jpg');
  raise exception 'FAIL: unconsented parent uploaded';
exception when insufficient_privilege then raise notice 'ok: no classroom upload without consent'; end $$;
select pg_temp.check((select count(*) from public.classroom_students) = 1, 'B sees only own child link');
reset role;

-- Teacher T sees only consented students in own classroom
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select pg_temp.check((select array_agg(display_name) from public.classroom_students) = array['Jayden'], 'T sees consented Jayden, not unconsented Eva');
select pg_temp.check((select count(*) from storage.objects where name like 'classroom/%') = 1, 'T sees consented student photo');
select pg_temp.check((select array_agg(key) from public.family_kv) = array['tracing:c_jayden:tr_1'], 'T reads Jayden tracing only, not family phrases');
insert into public.demonstrations (classroom_id, child_id, activity, items, outcome) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_jayden', 'tracing', '{APPLE}', 'success');
select pg_temp.check(true, 'T logs a demonstration for Jayden');
do $$ begin
  insert into public.demonstrations (classroom_id, child_id, activity, outcome) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_eva', 'signs', 'success');
  raise exception 'FAIL: logged for unconsented student';
exception when insufficient_privilege then raise notice 'ok: T cannot log for unconsented Eva'; end $$;
update public.classroom_students set parent_consent = true where child_id = 'c_eva';
reset role;
select pg_temp.check((select not parent_consent from public.classroom_students where child_id = 'c_eva'), 'teacher cannot grant consent');
reset role;

-- Teacher U sees nothing of Room 4
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'U sees no Room 4 students');
select pg_temp.check((select count(*) from public.demonstrations) = 0, 'U sees no Room 4 demonstrations');
select pg_temp.check((select count(*) from storage.objects where name like 'classroom/%') = 0, 'U sees no Room 4 photos');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'U reads no family data');
do $$ begin
  insert into public.demonstrations (classroom_id, child_id, activity, outcome) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c_jayden', 'signs', 'success');
  raise exception 'FAIL: U logged into Room 4';
exception when insufficient_privilege then raise notice 'ok: U cannot log into another classroom'; end $$;
reset role;

-- Parent A sees Jayden's demonstrations, B doesn't
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.check((select count(*) from public.demonstrations) = 1, 'A sees Jayden''s demonstration log');
reset role;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.check((select count(*) from public.demonstrations) = 0, 'B sees none of Jayden''s log');
reset role;

-- Parent A withdraws consent: T immediately loses access
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
update public.classroom_students set parent_consent = false where child_id = 'c_jayden';
reset role;
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'after consent withdrawn, T sees no student');
select pg_temp.check((select count(*) from public.demonstrations) = 0, 'after consent withdrawn, T sees no log');
select pg_temp.check((select count(*) from storage.objects where name like 'classroom/%') = 0, 'after consent withdrawn, T sees no photo');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'after consent withdrawn, T reads no tracing');
reset role;
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'anon sees no students');
do $$ begin
  perform public.classroom_by_code('ROOM04');
  raise exception 'FAIL: anon looked up a join code';
exception when insufficient_privilege then raise notice 'ok: anon cannot look up join codes'; end $$;
reset role;
select pg_temp.check(not has_function_privilege('anon', 'public.kv_put(text, text, jsonb, boolean, timestamptz)', 'execute'), 'anon cannot execute kv_put');
select pg_temp.check(not has_function_privilege('anon', 'public.teacher_sees_child(uuid, text)', 'execute'), 'anon cannot execute classroom helpers');
select pg_temp.check(not has_function_privilege('anon', 'public.classroom_by_code(text)', 'execute'), 'anon cannot execute classroom_by_code');
select pg_temp.check(has_function_privilege('anon', 'public.is_admin()', 'execute'), 'anon can still evaluate is_admin (public signer page policy)');
\echo ALL CLASSROOM RLS CHECKS PASSED
