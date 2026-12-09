# Turning on real accounts and cloud sync (Supabase)

Bloom With Me works in two modes:

| Mode | When | What happens |
|---|---|---|
| **Local demo mode** | No Supabase settings are present | A banner says "Supabase not configured". Sign-in is simulated, nothing is emailed, and everything stays on that one device. Fine for trying the app, **not** for real families. |
| **Supabase mode** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set | Parents get a real sign-in email (a 6-digit code, plus a fallback link). Children, phrases, practice logs and photos sync between the parent's devices. Admin pages open only for people you list as admins. |

This guide takes you from nothing to Supabase mode. It takes about 20 minutes and you don't need to write code.
You'll copy and paste a few things. Supabase's free plan is enough to start.

> You'll collect **two values** along the way: your **Project URL** and your **anon (public) key**.
> Keep them in a note while you work. The anon key is designed to be public (it's shipped inside the
> web app), and the database rules below protect the data. **Never** put the `service_role` / secret key
> in the app, in `.env`, or in GitHub.

---

## 1. Create a free Supabase project

1. Go to <https://supabase.com> and sign up (or sign in). GitHub sign-in works.
2. Click **New project**.
3. Name it `bloom-with-me`, choose a strong **database password** (save it in your password manager;
   the app doesn't need it), and pick the region closest to your families (for example *West US*).
4. Click **Create new project** and wait about a minute until the dashboard is ready.

## 2. Find your Project URL and anon key

1. In the left sidebar, open **Project Settings** (gear icon), then **API** (some dashboards call it **API Keys** / **Data API**).
2. Copy the **Project URL**. It looks like `https://abcdefghijklmnop.supabase.co`.
3. Copy the **anon public** key (a long string starting `eyJ...`). Newer dashboards may show a
   **publishable** key (`sb_publishable_...`) instead; that works too.
4. Do **not** copy the `service_role` / secret key.

## 3. Create the database tables and security rules (run the migration)

There are two migration files in `supabase/migrations/`. Run them **in order**:

1. `20261130000000_bloom_init.sql`: family data, the admin list, sync tables, and the private `bloom-media` storage bucket for photos and sign clips.
2. `20261201000000_classroom.sql`: classroom mode (teachers, classes, parent consent, turn log). See `docs/CLASSROOM.md`.

Both include their row-level security rules and are safe to run more than once.

**Option A, in the browser (easiest):**
1. In Supabase, open **SQL Editor**, then **New query**.
2. Open the first migration file on GitHub
   (`supabase/migrations/20261130000000_bloom_init.sql`), click **Raw**, select all, and copy.
3. Paste it into the SQL editor and click **Run**. You should see "Success. No rows returned".
   Then do the same with `20261201000000_classroom.sql` in a new query.
4. Check: **Table Editor** should list `parents`, `admins`, `family_kv` and `org_kv`, each with a
   shield icon or "RLS enabled", plus `teachers`, `classrooms`, `classroom_students` and `demonstrations`.
   **Storage** should list a bucket named `bloom-media` (private).

**Option B, with the Supabase CLI (for developers):**
```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF   # the part before .supabase.co
supabase db push                              # applies everything in supabase/migrations
```

When a later version of the app adds a new migration file, run it the same way (A: paste and run the new file; B: `supabase db push`).

## 4. Tell Supabase where your app lives (Site URL and Redirect URLs)

The sign-in link in the email must send parents back to your app. This is a dashboard-only step.

1. Open **Authentication**, then **URL Configuration**.
2. **Site URL**: your live address with no trailing slash. For Bloom that is `https://bloom-with-me.grok.me`
   once the new build is live there. Until then use `http://localhost:5173`.
3. **Redirect URLs**: click **Add URL** and add each of these:
   - `http://localhost:5173/login` (running the app on your own computer)
   - `https://bloom-with-me.grok.me/login`
   - `https://bloomwithme.grok.me/login`
   - Optional, if you host on Vercel/Netlify too: `https://*.vercel.app/login` or `https://*.netlify.app/login`.
   - **For "Forgot password?"** also add the same hosts with `/reset-password`: `https://bloom-with-me-blue.vercel.app/reset-password`, `https://bloom-with-me.grok.me/reset-password`, `https://bloomwithme.grok.me/reset-password` and `http://localhost:5173/reset-password` (or `https://*.vercel.app/reset-password`).
4. Click **Save**.

The app asks Supabase to return to `<the site the parent is on>/login` (sign-in links) or `<the site>/reset-password` (the Forgot password? email), so both addresses must be on this list.

**Forgot password?** Settings → Your account (signed in) and the wrong-password message (signed out) lead to `/forgot-password`: enter email, **Send reset link**. The email uses Supabase's **Reset Password** template (its default text works as is, because it contains `{{ .ConfirmationURL }}`; a branded copy is optional and needs custom SMTP). The link opens `/reset-password` with a recovery session, where they choose a new password twice and are signed in.

## 5. Branded sign-in and welcome emails (needs your own email sender, SMTP)

Supabase sends **Confirm signup** for a parent's very first sign-in and **Magic Link** after that.
Bloom's branded versions are ready in `supabase/templates/`:

| File | Use it for | Subject |
| --- | --- | --- |
| `magic_link.html` | **Magic Link** | `Your Bloom sign-in code` |
| `confirmation.html` (same body also in `confirm_signup.html`) | **Confirm signup** | `Your Bloom sign-in code` |
| `welcome.html` | Longer alternative for **Confirm signup** (tour of the app) | `Welcome to the Bloom family` |

Each one leads with the 6-digit code (`{{ .Token }}` in a large box) and has a smaller fallback link (`{{ .ConfirmationURL }}`) below. Supabase's default template has the link only, so these branded files must be pasted in the dashboard for the code to appear.

**Why you need SMTP first.** Free-tier projects created on or after 3 June 2026 cannot edit email templates while
they use Supabase's built-in sender (source: <https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier>).
This project was created on 29 Nov 2026, so the template editor stays locked until you connect your own sender.
The built-in sender also only delivers to your Supabase team's own addresses, about 2 emails per hour
(<https://supabase.com/docs/guides/auth/auth-smtp>), so **real parents can't sign in until SMTP is set up** anyway.

### 5a. Set up Resend (free plan is fine)

1. Create an account at <https://resend.com> and sign in.
2. **Domains**, then **Add domain**: add a domain you own (e.g. `bloomwithme.org`). Add the DNS records Resend shows
   (SPF/DKIM) at your domain registrar, then wait until Resend says **Verified**.
3. **API Keys**, then **Create API key** with "Sending access". Copy it once and keep it private, because it is the SMTP password.
4. In Supabase: **Authentication**, then **Emails**, then **SMTP Settings**, then turn on **Enable custom SMTP**:
   - **Sender email**: e.g. `hello@bloomwithme.org` (must be on your verified domain)
   - **Sender name**: `Bloom With Me`
   - **Host**: `smtp.resend.com`
   - **Port**: `465`
   - **Username**: `resend`
   - **Password**: the Resend API key from step 3
5. Click **Save**. Supabase then starts at 30 emails per hour. Raise that under **Authentication**, then **Rate Limits**, if needed.

### 5b. Paste the templates

1. **Authentication**, then **Emails**, then **Templates**, then **Magic Link**. Set the subject to `Your Bloom sign-in code`,
   paste the full contents of `supabase/templates/magic_link.html` into the body, and click **Save**.
2. Same for **Confirm signup**, pasting `supabase/templates/confirmation.html` (same subject).
3. Send yourself a sign-in from the app. You should see the green Bloom email with a big 6-digit code and a smaller link underneath.

If you use the Supabase CLI for local development, `supabase/templates/config.toml.snippet` has the same settings
(`[auth.email.template.*]` and `[auth.email.smtp]`) to copy into `supabase/config.toml`. Never commit the API key.

## 6. Make yourself an admin

Admins can open **Sign library**, **Signers admin** and **Payouts**, and publish clips and signer profiles for everyone.
Everyone else (parents) can only see their own family's data.

1. Open the app (step 7) and **sign in once** with your email, so your account exists.
2. In Supabase, open **SQL Editor**, then **New query**, paste this, put in your email, and click **Run**:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com'
on conflict do nothing;
```

3. In the app, sign out and back in (or reload). The admin pages now appear in the menu.

To remove an admin: `delete from public.admins where user_id = (select id from auth.users where email = 'them@example.com');`

**Teachers** (classroom mode) are added the same way, after the teacher has signed in once:

```sql
insert into public.teachers (user_id, display_name)
select id, 'Ms. Rivera' from auth.users where email = 'teacher@school.org'
on conflict (user_id) do nothing;
```

Details: `docs/CLASSROOM.md`.

## 7. Add the two values to the app

The app reads your two values when it is **built**. After changing them, restart `npm run dev` or redeploy.

**On your computer:**
1. In the project folder, copy `.env.example` to a new file named `.env`.
2. Fill it in:
   ```
   VITE_SUPABASE_URL=https://abcdefghijklmnop.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...your anon key...
   ```
3. Run `npm run dev`. The "Supabase not configured" banner should be gone.
   `.env` is ignored by git, so it won't be uploaded to GitHub.

**On your host** (wherever the live site runs):
- **Vercel:** Project, then **Settings**, then **Environment Variables**. Add both names and values for *Production* (and *Preview* if you like), then **Redeploy**.
- **Netlify:** Site configuration, then **Environment variables**. Add both, then **Trigger deploy**.
- **Cloudflare Pages:** Settings, then **Environment variables**. Add both, then redeploy.
- **GitHub Pages / other static hosts:** set the two variables in the build step (e.g. as repository *secrets* used by the build workflow).

This is a single-page app, so make sure your host sends unknown paths (like `/login`) to `index.html`.
Vercel and Netlify usually detect Vite and do this. If `/login` shows a 404, add a rewrite of `/*` to `/index.html`.

## 8. Test on two devices

1. **Phone:** open the live site, then tap **Grown-up sign in**, enter your email, and tap **Email me a code**.
2. Open the email **on the phone** and tap the button. You land back in the app, signed in.
3. Add a child (name + photo), say a few phrases on the talk board, and trace a couple of letters.
   The badge at the top should go **Syncing…**, then **Synced**.
4. **Laptop:** open the site and sign in with the **same email**. Type the **6-digit code** from the email. (The email also has a link, if you prefer to tap that on the same device.)
5. The child, photo, phrases and practice history should appear within a few seconds.
6. Change something on the laptop, then reload the phone. It should show the change.
7. Turn the phone's Wi-Fi off, trace a letter (badge: **Offline · will sync later**), and turn Wi-Fi back on.
   It syncs automatically.
8. Sign out on a shared device. That device's copy of the family data is wiped. The cloud copy stays.

---

## How syncing works (plain language)

- **Local first.** Every change is saved on the device straight away, so the app works offline and stays fast.
  When the device is online, changes are sent to Supabase about a second later.
- **On sign-in** the app downloads the family's data and merges it with what's on the device.
- **If the same thing was changed on two devices, the most recent change wins** ("last write wins").
  Each item carries an `updated_at` time, and the newer one is kept. The rules in detail:
  - Each item is synced separately: one child profile, one photo, one practice event.
  - Practice history (tracing progress and "confusion" moments) is **add-only**. Every event is its own item,
    so two devices never overwrite each other's history.
  - The **phrase list** is a single item. If two devices use phrases at the very same time while one is offline,
    the later device's usage counts win and a few counts from the other may be lost. Nothing breaks; suggestions just re-learn.
  - Times come from each device's clock. If a device's clock is badly wrong, its edits may win or lose unfairly.
    Keeping devices on automatic time avoids this.
  - Deletes sync too: a deleted item is marked deleted, not silently resurrected.
- **Admin content** (verified sign clips, published signer profiles) is downloaded by everyone, signed in or not.
  Only admins can upload or change it. Signer pay rates, hours and payout records are **admin-only** and never
  sent to other users' devices. Public signer pages use a trimmed copy without any pay data.
- Things that stay on one device on purpose: the signer usage-bonus play counter (counted on the admin's device only, for now)
  and app preferences.

## Privacy: what we store about kids

We store the minimum needed for the app to work for a family:

| Stored | Where | Who can read it |
|---|---|---|
| Parent email (for sign-in) | Supabase Auth + `parents` | That parent; the project owner via the dashboard |
| Child first name, restroom-sign choice (boy / girl / not set), optional photo | `family_kv`, `bloom-media/family/<parent-id>/` | That parent only (row-level security) |
| Phrases + usage counts, tracing progress, confusion log | `family_kv` | That parent only |

- **No child email, no child account, no birthdate, no location, no analytics trackers.** Children never sign in;
  a parent signs in and picks the child.
- Photos are stored in a **private** bucket. Each family's files sit in a folder named after the parent's account id,
  and the storage rules only let that parent read or write it. File names are content fingerprints, not names.
- Deleting a child in the app deletes their profile item; their photo is removed from the profile. To erase
  **everything** for a family, delete the user under **Authentication**, then **Users**. Their `parents` row and data cascade
  (also remove their `bloom-media/family/<id>/` folder under **Storage**).
- Supabase is the data processor. Its Data Processing Addendum is available from your Supabase organization settings.

### COPPA / FERPA notes (not legal advice)

- **COPPA** (US, children under 13): Bloom is designed so the *parent* is the account holder and provides the child's
  information directly, which keeps collection minimal. If Bloom ever lets children create accounts, collects
  more about children, adds third-party analytics or ads, or is used directly by kids without a parent, you will
  likely need verifiable parental consent, a children's privacy notice, and data-retention and deletion policies.
  The FTC's 2025 COPPA Rule update tightens these duties, including written data-security programs and limits on retention.
- **FERPA** (US schools): FERPA applies to *schools* and the education records they hold. If schools or teachers start
  using Bloom with students, Bloom may act as a "school official" processing records on the school's behalf.
  Expect schools to require a data-privacy agreement, often a state student-privacy DPA (e.g. California SOPIPA / AB 1584 terms).
- **Biometrics:** Bloom does **not** use face recognition or any camera-based identification of children (see `docs/CLASSROOM.md` for why: COPPA, FERPA, Illinois BIPA and other state laws).
- **Classroom mode** shares a child with a teacher only after the parent opts in per class, shares only first name, optional photo, favorite picture, tracing progress and the turn log, and stops the moment consent is withdrawn.
- Have a privacy lawyer review your privacy policy and any school agreements before launch.

## Troubleshooting

- **The banner still says "Supabase not configured".** The two variables aren't reaching the build. Check the spelling
  (`VITE_` prefix), that there are no quotes or spaces, then restart `npm run dev` or redeploy.
- **"We couldn't reach the sign-in server."** The Project URL is wrong, or the device is offline.
- **The email link opens a 404 page.** Add the SPA rewrite (step 7) and make sure `<site>/login` is in Redirect URLs (step 4).
- **The email link goes to `localhost`.** Fix the **Site URL** (step 4).
- **"Expired" or "invalid" link/code.** Links work once and expire. Send a new one. Email scanners that "pre-click" links can
  use them up; typing the 6-digit code avoids that.
- **No email arrives.** Check spam. Without custom SMTP, Supabase only emails your own team's addresses, about 2 per hour (step 5).
- **No 6-digit code in the email.** The branded template (with `{{ .Token }}`) isn't in use yet. See step 5.
- **Admin pages don't show.** Run the step 6 SQL with the exact email you signed in with, then reload.
- **Testing the database rules (developers):** `scripts/test-rls.sh` runs 26 row-level-security checks against a local Postgres.

## Staff and parent roles

Run `supabase/migrations/20261202000000_roles.sql` after the classroom migration. It adds staff (BII / teacher / staff) and linked-parent sign-in. See `docs/ROLES.md` for what each role can see and how to make someone staff.
