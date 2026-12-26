# Staff and parent sign-in

Bloom With Me has three kinds of people. Grown-ups sign in with the same email link or 6-digit code. Kids never sign in with email.

| Who | How they sign in | What they see |
|---|---|---|
| **Kids** | **I'm a kid** on the sign-in page or **Kids sign in** on Home. Never an email. Family device: tap your photo card. Classroom mode: tap your photo card, then the optional favorite-picture check. If no profiles exist on the device yet, a grown-up must sign in first and add the child. | Their own activities |
| **Parent or family account** | Email link. The account that creates a child's profile holds that child's data | Everything for their own children (unchanged) |
| **Linked parent or guardian** | Email link, then **My child's progress** → type the 8-character link code from staff | Only the linked child's tracing, homework, confusion flags, classroom turns and staff reviews. Read-only |
| **Staff: BII, teacher or staff** | Email link ("Teacher, BII or staff" on the sign-in page), then **Staff dashboard** | A roster of consented students in their classes, with a drill-down per student. They can mark a week reviewed and create parent link codes |
| **Bloom admin** (`public.admins`) | Email link | Every class, plus **Staff accounts** to add, scope and remove staff |

## What the database enforces (`supabase/migrations/20261202000000_roles.sql`)

- `staff_members` (role `bii`/`teacher`/`staff`, `all_classes`) and `staff_classrooms`: only admins can write them. A staff member covers every class (`all_classes`), the classes an admin assigned, and the classes they teach.
- Staff read a child's work only while the parent's **classroom consent is on** and the child is in one of their classes. Turning consent off removes access immediately.
- `parent_invites`: one-time codes that expire after 14 days. Only in-scope staff, or the account that holds the child, can create them.
- `parent_links`: created only by redeeming a code (a database trigger fills in the child). A linked parent reads only that child's rows: `tracing:<child>:*`, `lessons:progress:<child>`, `confusion:*` where the event's child matches, and the family's `lessons:week:*` plan. They never see family phrases, photos, the child list or siblings, and they can't write anything.
- `student_reviews`: a fixed status (On track / Needs practice / Great week), with no free-text notes about children. The reviewer's name comes from their staff record.
- Helpers that bypass RLS live in the unexposed `private` schema, so they are not API endpoints.
- 53 checks in `supabase/tests/roles_rls_test.sql` (run `scripts/test-rls.sh`).

## Owner steps

**Make yourself or a teacher staff.** The person signs in once with their email. Then either:

- in the app, sign in as a Bloom admin → **Staff dashboard** → **Staff accounts** → enter the email, name, role and classes → **Add staff member**; or
- in the Supabase SQL editor:

```sql
insert into public.staff_members (user_id, display_name, role, all_classes)
select id, 'Ms. Rivera', 'teacher', false from auth.users where email = 'teacher@school.org'
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, all_classes = excluded.all_classes;
-- give them a class (repeat per class), unless all_classes = true:
insert into public.staff_classrooms (staff_id, classroom_id)
select u.id, c.id from auth.users u, public.classrooms c where u.email = 'teacher@school.org' and c.name = 'Room 4';
```

A teacher who should also run a class on the big screen still needs a row in `public.teachers` (see `docs/CLASSROOM.md`).

**Link a parent.** In the Staff dashboard, open the student → **Create a parent link code** → email or copy the code for the parent. If the teacher forgets to give a code first, the parent can generate a share code on **My child's progress** and email it to the teacher. Teachers can copy the student's active link code (teacher-created or parent-created) from the classroom roster or staff drill-down and share it with the day's BII.

**BII day sessions.** A BII signs out at the end of the day. A teacher can tap **Sign out BII** to end an active BII session immediately. If the BII forgets, Bloom signs out **only BII sessions** after the after-school cutoff (default 15:30 local time, configurable). Parent and teacher accounts stay signed in. They sign in and type it on **My child's progress**. The code works once and expires after 14 days. The account that holds the child, the parent or staff can remove a link.

In **demo mode** (no Supabase), any signed-in grown-up can try both sides on one device. **Load a sample class** adds six sample students with no real children's data.
