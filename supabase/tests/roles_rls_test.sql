-- RLS checks for staff and parent roles (runs after classroom_rls_test.sql).
-- Accounts: A = 1111 (holds Jayden), B = 2222 (holds Eva), Admin = 3333, Teacher T = 4444 (Room 4), Teacher U = 5555 (Room 9),
-- Staff S = 6666 (assigned Room 4 only), Staff W = 7777 (all classes), Parent P = 8888 (linked to Jayden), Parent Q = 9999 (no link).
\set ON_ERROR_STOP 1
reset role;
insert into auth.users values
  ('66666666-6666-6666-6666-666666666666','s@bloom.org'), ('77777777-7777-7777-7777-777777777777','w@bloom.org'),
  ('88888888-8888-8888-8888-888888888888','p@home.com'), ('99999999-9999-9999-9999-999999999999','q@home.com')
on conflict do nothing;
insert into public.parents (id, email) values
  ('66666666-6666-6666-6666-666666666666','s@bloom.org'), ('77777777-7777-7777-7777-777777777777','w@bloom.org'),
  ('88888888-8888-8888-8888-888888888888','p@home.com'), ('99999999-9999-9999-9999-999999999999','q@home.com')
on conflict do nothing;

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'ok: %', msg; end $$;

-- Setup: A re-consents Jayden in Room 4 and writes work rows; B puts Eva in Room 9 with consent.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
update public.classroom_students set parent_consent = true where child_id = 'c_jayden';
select public.kv_put('family', 'lessons:progress:c_jayden', '[{"childId":"c_jayden","week":1,"done":["card_1"]}]', false, now());
select public.kv_put('family', 'lessons:week:1', '{"week":1,"subjects":[]}', false, now());
select public.kv_put('family', 'confusion:cf_1', '{"childId":"c_jayden","phrase":"I want water","signal":"repeat"}', false, now());
select public.kv_put('family', 'confusion:cf_2', '{"childId":"c_sibling","phrase":"Bath time","signal":"no-response"}', false, now());
select public.kv_put('family', 'tracing:c_sibling:tr_2', '{"kind":"word","value":"CAT"}', false, now());
select public.kv_put('family', 'phrases', '["private family phrase"]', false, now());
reset role;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
insert into public.classroom_students (classroom_id, child_id, display_name, parent_consent)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'c_eva', 'Eva', true);
select public.kv_put('family', 'tracing:c_eva:tr_9', '{"kind":"letter","value":"E"}', false, now());
reset role;

-- Nobody can make themself staff; the admin can.
select pg_temp.as_user('66666666-6666-6666-6666-666666666666');
do $$ begin
  insert into public.staff_members (user_id, role) values ('66666666-6666-6666-6666-666666666666', 'bii');
  raise exception 'FAIL: user made themself staff';
exception when insufficient_privilege then raise notice 'ok: a user cannot make themself staff'; end $$;
select pg_temp.check(not private.is_staff(), 'S is not staff before the admin adds them');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'non-staff reads no family rows');
reset role;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.check((select count(*) from public.parents where email = 's@bloom.org') = 1, 'admin can look up an account by email');
insert into public.staff_members (user_id, display_name, role) values ('66666666-6666-6666-6666-666666666666', 'Ms. S', 'bii');
insert into public.staff_members (user_id, display_name, role, all_classes) values ('77777777-7777-7777-7777-777777777777', 'Mr. W', 'staff', true);
insert into public.staff_classrooms (staff_id, classroom_id) values ('66666666-6666-6666-6666-666666666666', 'aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.staff_members) = 2, 'admin sees all staff');
reset role;

-- Staff S: scoped to Room 4.
select pg_temp.as_user('66666666-6666-6666-6666-666666666666');
select pg_temp.check(private.is_staff(), 'S is staff');
select pg_temp.check((select count(*) from public.parents) = 1, 'staff sees only their own account email');
select pg_temp.check((select array_agg(name) from public.classrooms) = array['Room 4'], 'S sees only Room 4');
select pg_temp.check((select array_agg(child_id) from public.classroom_students) = array['c_jayden'], 'S roster is Jayden only');
select pg_temp.check((select count(*) from public.family_kv where key = 'tracing:c_jayden:tr_1') = 1, 'S reads Jayden tracing');
select pg_temp.check((select count(*) from public.family_kv where key = 'lessons:progress:c_jayden') = 1, 'S reads Jayden homework results');
select pg_temp.check((select count(*) from public.family_kv where key = 'lessons:week:1') = 1, 'S reads the family lesson plan');
select pg_temp.check((select array_agg(key) from public.family_kv where key like 'confusion:%') = array['confusion:cf_1'], 'S reads only Jayden''s confusion flags');
select pg_temp.check((select count(*) from public.family_kv where key like 'tracing:c_sibling:%' or key = 'phrases') = 0, 'S cannot read a sibling not in class or family phrases');
select pg_temp.check((select count(*) from public.family_kv where parent_id = '22222222-2222-2222-2222-222222222222') = 0, 'S cannot read Eva (other class)');
select pg_temp.check((select count(*) from public.demonstrations) >= 1, 'S reads Room 4 turn log');
select pg_temp.check(not public.kv_put('family', 'tracing:c_jayden:tr_1', '{"kind":"letter","value":"Z"}', false, now() + interval '1 day')
  or (select value->>'value' from public.family_kv where key = 'tracing:c_jayden:tr_1') <> 'Z', 'S cannot overwrite Jayden''s work');
do $$ begin
  insert into public.staff_classrooms (staff_id, classroom_id) values ('66666666-6666-6666-6666-666666666666', 'bbbbbbbb-0000-0000-0000-000000000002');
  raise exception 'FAIL: staff widened own scope';
exception when insufficient_privilege then raise notice 'ok: staff cannot widen their own scope'; end $$;
do $$ begin
  update public.staff_members set all_classes = true where user_id = '66666666-6666-6666-6666-666666666666';
  if (select all_classes from public.staff_members where user_id = '66666666-6666-6666-6666-666666666666') then raise exception 'FAIL: staff granted themself all classes'; end if;
  raise notice 'ok: staff cannot grant themself all classes';
end $$;
insert into public.parent_invites (code, owner_id, child_id, display_name) values ('JAYD2345', '11111111-1111-1111-1111-111111111111', 'c_jayden', 'Jayden');
insert into public.parent_invites (code, owner_id, child_id, display_name, expires_at) values ('OLDC2345', '11111111-1111-1111-1111-111111111111', 'c_jayden', 'Jayden', now() - interval '1 minute');
insert into public.parent_invites (owner_id, child_id, display_name) values ('11111111-1111-1111-1111-111111111111', 'c_jayden', 'Jayden');
select pg_temp.check((select count(*) from public.parent_invites where code not in ('JAYD2345','OLDC2345') and code ~ '^[A-HJ-NP-Z2-9]{8}$') = 1, 'invite codes are generated (8 unambiguous chars)');
do $$ begin
  insert into public.parent_invites (owner_id, child_id, display_name) values ('22222222-2222-2222-2222-222222222222', 'c_eva', 'Eva');
  raise exception 'FAIL: S made an invite for a child outside their class';
exception when insufficient_privilege then raise notice 'ok: staff cannot invite for a child outside their scope'; end $$;
insert into public.student_reviews (owner_id, child_id, status, reviewer_name) values ('11111111-1111-1111-1111-111111111111', 'c_jayden', 'great-week', 'Spoofed');
select pg_temp.check((select reviewer_name from public.student_reviews limit 1) = 'Ms. S', 'reviewer name comes from the staff record');
do $$ begin
  insert into public.student_reviews (owner_id, child_id, status) values ('22222222-2222-2222-2222-222222222222', 'c_eva', 'on-track');
  raise exception 'FAIL: S reviewed a child outside their class';
exception when insufficient_privilege then raise notice 'ok: staff cannot review a child outside their scope'; end $$;
reset role;

-- Staff W (all classes) sees both rosters; Teacher U (not staff) still sees only Room 9.
select pg_temp.as_user('77777777-7777-7777-7777-777777777777');
select pg_temp.check((select count(*) from public.classroom_students) = 2, 'all-classes staff sees both students');
select pg_temp.check((select count(*) from public.family_kv where key in ('tracing:c_jayden:tr_1', 'tracing:c_eva:tr_9')) = 2, 'all-classes staff reads both children''s tracing');
reset role;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select pg_temp.check((select array_agg(child_id) from public.classroom_students) = array['c_eva'], 'teacher U still sees only own class');
reset role;

-- Parent P redeems the code and sees only Jayden, read-only.
select pg_temp.as_user('88888888-8888-8888-8888-888888888888');
select pg_temp.check((select count(*) from public.family_kv) = 0, 'P reads nothing before linking');
do $$ begin
  insert into public.parent_links (owner_id, child_id, display_name) values ('22222222-2222-2222-2222-222222222222', 'c_eva', 'Eva');
  raise exception 'FAIL: parent linked a child without a code';
exception when invalid_parameter_value then raise notice 'ok: parent cannot link a child without a code'; end $$;
do $$ begin
  insert into public.parent_links (invite_code) values ('OLDC2345');
  raise exception 'FAIL: expired code worked';
exception when invalid_parameter_value then raise notice 'ok: expired code is rejected'; end $$;
insert into public.parent_links (invite_code) values (' jayd2345 ');
select pg_temp.check((select array_agg(display_name) from public.parent_links) = array['Jayden'], 'P is linked to Jayden');
select pg_temp.check((select count(*) from public.family_kv where key in ('tracing:c_jayden:tr_1', 'lessons:progress:c_jayden', 'confusion:cf_1', 'lessons:week:1')) = 4, 'P reads Jayden''s tracing, homework, confusion flags and plan');
select pg_temp.check((select count(*) from public.family_kv where key in ('confusion:cf_2', 'tracing:c_sibling:tr_2', 'phrases', 'tracing:c_eva:tr_9')) = 0, 'P cannot read the sibling, family phrases or Eva');
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'P cannot list classroom rosters');
select pg_temp.check((select count(*) from public.classrooms) = 0, 'P cannot list classrooms');
select pg_temp.check((select count(*) from public.demonstrations where child_id = 'c_jayden') >= 1, 'P reads Jayden''s classroom turns');
select pg_temp.check((select count(*) from public.student_reviews) = 1, 'P reads the staff review');
select pg_temp.check((select count(*) from public.parent_invites) = 0, 'P cannot read invite codes');
select pg_temp.check(not public.kv_put('family', 'tracing:c_jayden:tr_1', '{"kind":"letter","value":"Z"}', false, now() + interval '1 day')
  or (select value->>'value' from public.family_kv where key = 'tracing:c_jayden:tr_1') <> 'Z', 'P cannot change Jayden''s work');
do $$ begin
  insert into public.student_reviews (owner_id, child_id, status) values ('11111111-1111-1111-1111-111111111111', 'c_jayden', 'great-week');
  raise exception 'FAIL: parent wrote a staff review';
exception when insufficient_privilege then raise notice 'ok: parents cannot write staff reviews'; end $$;
do $$ begin
  insert into public.parent_invites (owner_id, child_id, display_name) values ('11111111-1111-1111-1111-111111111111', 'c_jayden', 'Jayden');
  raise exception 'FAIL: linked parent minted an invite';
exception when insufficient_privilege then raise notice 'ok: linked parents cannot mint invites'; end $$;
reset role;

-- Parent Q: the used code doesn't work again; Q sees nothing.
select pg_temp.as_user('99999999-9999-9999-9999-999999999999');
do $$ begin
  insert into public.parent_links (invite_code) values ('JAYD2345');
  raise exception 'FAIL: used code worked twice';
exception when invalid_parameter_value then raise notice 'ok: a code works only once'; end $$;
select pg_temp.check((select count(*) from public.family_kv) = 0, 'unlinked parent reads no family rows');
select pg_temp.check((select count(*) from public.student_reviews) = 0, 'unlinked parent reads no reviews');
select pg_temp.check((select count(*) from public.parent_links) = 0, 'unlinked parent sees no links');
reset role;

-- A (the account that holds Jayden) sees who is linked and can remove the link.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.check((select count(*) from public.parent_links) = 1, 'the child''s account sees its links');
reset role;

-- Consent withdrawn: staff lose access at once; the linked parent keeps their child's view.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
update public.classroom_students set parent_consent = false where child_id = 'c_jayden';
reset role;
select pg_temp.as_user('66666666-6666-6666-6666-666666666666');
select pg_temp.check((select count(*) from public.family_kv where parent_id <> '66666666-6666-6666-6666-666666666666') = 0, 'after consent withdrawn, staff read no work');
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'after consent withdrawn, staff roster is empty');
reset role;
select pg_temp.as_user('88888888-8888-8888-8888-888888888888');
select pg_temp.check((select count(*) from public.family_kv where parent_id = '11111111-1111-1111-1111-111111111111' and key = 'tracing:c_jayden:tr_1') = 1, 'linked parent still reads Jayden');
delete from public.parent_links;
select pg_temp.check((select count(*) from public.family_kv where parent_id <> '88888888-8888-8888-8888-888888888888') = 0, 'after unlinking, P reads nothing');
reset role;

-- Admin removes staff: access ends.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
delete from public.staff_members where user_id = '77777777-7777-7777-7777-777777777777';
reset role;
select pg_temp.as_user('77777777-7777-7777-7777-777777777777');
select pg_temp.check((select count(*) from public.classroom_students) = 0, 'removed staff see no roster');
reset role;

select pg_temp.as_user(null);
do $$ begin
  perform count(*) from public.parent_links;
  raise exception 'FAIL: anon could query parent_links';
exception when insufficient_privilege then raise notice 'ok: anon has no access to role tables'; end $$;
reset role;
select pg_temp.check(not has_function_privilege('anon', 'private.can_view_family_row(uuid, text, jsonb)', 'execute'), 'anon cannot execute role helpers');
select pg_temp.check(not has_schema_privilege('anon', 'private', 'usage'), 'anon has no access to the private schema');
\echo ALL ROLES RLS CHECKS PASSED
