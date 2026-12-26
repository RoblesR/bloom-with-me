# Classroom / big-screen mode

For teachers with a 55–86" touch display (or any big screen). Children come up one at a time and show what they
learned: tracing, signs and phrases. The teacher marks each turn, and a dashboard shows who has and hasn't had a turn.

## How it works

1. **Teacher account.** A Bloom admin adds the teacher (see *Setup*). The teacher signs in with the normal email link,
   and a **Classroom** item appears in the menu.
2. **Create a class.** On **Classroom**, type a name (e.g. *Room 4*) and click **Create class**. You get a 6-letter **join code**.
3. **Email the join code.** On the Classroom dashboard the teacher can enter a parent email and send the join code (Custom SMTP when `VITE_BLOOM_SMTP_HOOK` is set, otherwise a ready-to-send mail-app message). If a parent enters a code that is already linked for that child, Bloom says **This code was already added for this child**.
4. **Parents add their child, with consent.** Each parent signs in, opens **Children**, and under *Classroom* enters the join code,
   picks their child, optionally picks the child's **favorite picture** and whether to share the profile photo, and ticks
   the consent box. Nothing is shared until they do. They can **withdraw consent** or **remove** the child at any time.
   The teacher loses access immediately.
5. **Big-screen mode.** On the dashboard click **Open big-screen mode** (then **Full screen**). The screen shows a grid of
   photo cards (or first initials), with only children whose parent consented.
6. **A child finds themselves** by tapping their own card. If their parent set a favorite picture, the child picks it out of four
   ("Which picture is yours?"). After two misses it says "Let's ask your teacher for help" and goes back to the class.
   This is a friendly "is this you?" check, **not** a password or security control.
7. **Call up.** In the top bar the teacher chooses a student (or **Surprise pick**). Their card glows and the screen says
   *"Hey Jayden, come show what you learned!"*
8. **The turn.** The child's name, photo and progress so far (letters and words traced, turns this week) load.
   The top bar switches between **Tracing** (a word they've practiced, letter by letter, in the protected writing area),
   **Signs** (verified clips only; otherwise "sign clip needed" plus fingerspelling) and **Phrases**. The teacher taps
   **⭐ Did it!** or **Needs help** to log each activity, then **Done, great job!**. The screen celebrates, then returns to the class.
9. **Walk-away safety.** If nobody touches the screen for 90 seconds during a turn (or after a call-up), it returns to the class grid.
10. **Dashboard.** For each student: turns today, turns this week, last turn, last result, and the student's active link code
   (teacher-created or parent-created) so the teacher can copy it for the day's BII. Lists of who hasn't gone up today
   and this week. **Download CSV** (this week or the last 30 days) with columns date, time, student, activity, items, outcome.
   Turns are counted as sessions: logs less than 30 minutes apart count as one turn.

## Setup (Supabase)

1. Run the second migration, `supabase/migrations/20261201000000_classroom.sql`, the same way as the first
   (SQL editor: paste and Run; or CLI: `supabase db push`). See `docs/SUPABASE_SETUP.md` step 3.
2. The teacher signs in to the app once, so their account exists.
3. As the project owner, run this in the SQL editor (put in the teacher's email):

```sql
insert into public.teachers (user_id, display_name)
select id, 'Ms. Rivera' from auth.users where email = 'teacher@school.org'
on conflict (user_id) do update set display_name = excluded.display_name;
```

To remove a teacher: `delete from public.teachers where user_id = (select id from auth.users where email = 'teacher@school.org');`
Their classes, roster links and logs are removed with them.

In **demo mode** (no Supabase), any signed-in person can try the teacher side, and everything stays on that one device.

## What the teacher can and can't see (enforced by the database, not just the app)

| Data | Teacher of that class | Other teachers | Other parents |
|---|---|---|---|
| Child's first name, shared photo, favorite picture (only if the parent consented) | ✅ | ❌ | ❌ |
| Child's tracing progress (letters/words traced) | ✅ read-only, while consent is on | ❌ | ❌ |
| Family phrases, other children, parent email, confusion log | ❌ | ❌ | ❌ |
| Classroom turn log for that child | ✅ while consent is on (the parent can always read it) | ❌ | ❌ |

- Teachers **cannot** add children or turn consent on. Only the parent can. Teachers can remove a child from their class.
- Parents can't browse classes; they need the join code.
- Withdrawing consent hides the child, their photo, progress and turn log from the teacher right away, and the app deletes the shared classroom photo.
- 31 automated row-level-security checks cover this (`scripts/test-rls.sh`).

Stored for classroom mode: in `classroom_students` the class, child id, parent id, first name, photo path, favorite picture and consent time;
in `demonstrations` the class, child, teacher, activity, items, outcome and time. No child email, birthdate, grades, or free-text notes.

## No face recognition or camera ID (intentional)

Bloom does **not** identify children by face, voice or any other biometric, and never turns on a camera to work out who
is at the screen. Biometric identification of minors raises serious legal issues, including **COPPA** (children's personal
information, biometrics included in the FTC's 2025 rule update), **FERPA** (student records held by schools), and state
biometric-privacy laws such as **Illinois BIPA** (written consent and retention schedule; private right of action),
**Texas CUBI**, **Washington's** biometric law, and state student-privacy laws. It would need legal review, explicit
written parental consent, data-retention and deletion policies, and school agreements. Tapping your own photo card is
simple, private, and teaches self-recognition too, so camera ID is left out on purpose.

*Not legal advice. Have a privacy lawyer review classroom use and any school data-privacy agreement (DPA) before rollout.*

## Tips for big touch screens

- Use **Full screen** and the browser's kiosk or "app" mode if your display supports it.
- Cards and buttons scale with the screen width; on an 86" display the tap targets are several inches wide.
- The writing area keeps the same protections as everywhere else: one stroke at a time, palms ignored, no buttons inside it.
