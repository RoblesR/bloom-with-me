# Bloom With Me

**Sign, speak, and see it together.** A calm sign language and communication web app for kids with
Down syndrome, autism, and speech differences, and the grown-ups who love them. Built by Ricardo Robles as the
front door to **Bloom**, a nonprofit program. It is free for people who join the Bloom program. Schools
outside the program pay for access. State grants need impact reporting, and the app produces it (see the
confusion signal below).

> **No generated or animated signing. Anywhere.** Every sign is a real person: a recorded Deaf or native ASL
> signer, or a properly licensed clip. A clip plays only if it has a license or release **and** a Deaf
> reviewer has marked it verified. Anything flagged synthetic (avatar, AI video) is refused. When there's no
> playable clip, the app says **"Sign clip needed"** and fingerspells, using verified letter clips or clearly
> labeled still handshape diagrams. Tests enforce this (`src/lib/sign/policy.test.ts`), including a check
> that no avatar, 3D, or text-to-video signing code or dependency exists in the app.

## What it does

| Area | Route | What works now |
|---|---|---|
| **Talk board** (triple channel) | `/board` | Every phrase plays **voice** (Web Speech API at a slower 0.8 rate), a **sign panel** (real clips back-to-back), and a **main picture**, all at once. "X or Y" questions become big tappable choice cards, one per option. Parents can attach their own photo to any picture or place (e.g. the local restaurant). Places the parent names get a generic labeled storefront, never a company logo. Restroom phrases show a boy or girl restroom pictogram chosen from the logged-in child's profile, which is independence training for reading the real door. Yes/no questions get Yes/No answer cards. All pictograms are original SVGs |
| **Sideboard keyboard** | every screen (top-bar button) | Parent taps **Type a phrase** in the top bar and a big on-screen keyboard slides out. A typed phrase is saved forever and played right away. Phrases are ranked by usage count plus a decaying recency boost, and come seeded with "Do you need to go to the restroom?", "Are you thirsty?", "Do you want some water?" and more |
| **Trace & sign** (WordLoop) | `/trace`, Homework words, flashcards, classroom turns | **Every word runs one shared sequence** (`src/lib/wordloop`): 1) the child traces each letter (constrained to stroke paths with a tolerance corridor, stroke order and direction, start dots and arrows, gentle snapping), with no fingerspelling yet; 2) the sign panel fingerspells the whole word letter by letter (verified letter clips, or labeled cards when a clip is missing), highlighting the current letter; 3) "You just spelled apple, great job!"; 4) the full-word sign (verified clip or "sign clip needed"); 5) the word is spoken. Each step waits for the previous one to end (clip/speech end events with a timeout fallback). Parents set the pause between steps and slow mode. Replay is in the top bar, and completion is logged to progress or the classroom turn. **Bilingual:** with two spoken languages on, each letter is said in both, then ASL fingerspelling, then LSM/CSL, both praises, ASL then LSM/CSL word sign, and the word in both; replays follow the child's active language ([docs/LANGUAGES.md](docs/LANGUAGES.md)) |
| **Homework** | `/homework` | Freeform crayon canvas for schoolwork, with an optional worksheet photo underneath |
| **Grown-up sign in** | `/login`, `/profiles` | Email magic-link + 6-digit code sign-in via Supabase (labeled local demo mode when not configured), multiple child profiles (name, restroom sign: boy/girl/not set, optional photo), and a greeting by time of day: "Good morning, Jayden" / "Good afternoon, Eva" / "Good evening, …" |
| **Confusion signal** | `/review` | Logged quietly, never shown to the child, when a question gets no response within 10 s, the child taps away within 3 s, or the same phrase repeats within 20 s. The parent review page filters by date range, lists phrases to practice, and exports **CSV** (`child, phrase, timestamp, signal`) for quarterly progress and grant impact reports |
| **Sign library** | `/signs` | Upload a recorded clip per gloss (stored on the device), with signer, license/release, a consent checkbox, and a Deaf-reviewed toggle. Shows coverage of the starter list |
| **Featured signers** | `/signers`, `/admin/signers` | Public **Meet our signers** page (for TikTok marketing). Admin can add, remove, and reorder signers (drag or ↑/↓, order saved), set profile, links, optional self-described identity, release status, and rate, and attach sessions with gloss-tagged clips (time ranges or separate files) that flow into the sign library. Flashcards per session |
| **Payouts tracker** | `/admin/payouts` | Record keeping only: sessions per signer (date, hours, rate, default $125–$150/h), twice-monthly periods, optional bonus (manual or by rule: $ per verified clip / $ per 100 plays), CSV |
| **Classroom / big screen** | `/classroom`, `/classroom/:id/screen` | Teacher classes with join codes, and parents add a child with explicit consent. Big-screen roster of photo cards: tap your own card, with an optional favorite-picture check (no cameras or face recognition). The teacher calls a child up ("Hey Jayden, come show what you learned!"), runs a tracing/signs/phrases turn, and logs ⭐ did it / needs help. Dashboard shows who has and hasn't gone today or this week, with CSV export. Returns to the roster after 90 s idle |
| **Settings** | `/settings` | Tracing tolerance (gentle / normal / tight), snap strength, and upper or lower case |

Accessibility: large tap targets (64 px buttons), WCAG AA colors on cream, `prefers-reduced-motion`
respected globally, labeled controls and live regions for screen readers, keyboard support, and a skip link.

## Languages

Pick one or two spoken languages (English, Español, 中文) with one tap in the top bar (🗣). Every spoken
element plays in both (primary first), and signs follow: English = ASL, Spanish = LSM (Mexican Sign Language),
Chinese = CSL. A family's home languages (on the child profile) are the suggested pair. LSM and CSL clips are
not recorded yet, so they show "not yet recorded": ASL is never substituted and nothing is generated.
**Spanish and Chinese text needs native-speaker review.** See **[docs/LANGUAGES.md](docs/LANGUAGES.md)**.

## Setup

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest (unit tests)
npm run build    # type-check + production build to dist/
npm run og       # regenerate public/og.jpg (Python 3 + Pillow)
```

**Classroom / big-screen mode:** teachers run a class on a big touch display; children tap their own photo card
(no face recognition), show tracing, signs and phrases, and the teacher logs each turn. See **[docs/CLASSROOM.md](docs/CLASSROOM.md)**.

**Accounts and cloud sync:** copy `.env.example` to `.env` and fill in your Supabase Project URL and anon key.
Without them the app runs in a clearly labeled **local demo mode** (simulated sign-in, data on this device only).
Step-by-step, non-developer setup: **[docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)**.

**Install on a phone:** this repo has a web app manifest, icons, and a service worker (`public/sw.js`). A commit does not update grok.me. See **[docs/PWA.md](docs/PWA.md)**.

Brand: cream `#F4EFE4`, sage `#6E8F62`, forest `#1E4A32`, leaf `#D7E4CB`, coral `#B84332`, gold `#C8922A`.
Assets: hand-authored `public/favicon.svg`, programmatic 1200×630 `public/og.jpg` (`scripts/make_og.py`), and
`src/lib/og/site.json` (title, description, URL, og image). Non-game config, so there is no `x:game` meta
and no `x-banner.jpg`.

## Architecture

Vite + React 19 + TypeScript, React Router, and Vitest (jsdom + fake-indexeddb).

```
src/
  lib/storage/store.ts     KVStore interface: IndexedDBStore (default), MemoryStore (tests)
  lib/board/               choice parsing, concept → pictogram, triple-channel plan, speech, parent photos
  lib/sign/                gloss conversion, SignSource (manifest / local uploads / featured signers),
                           playback policy (verified + licensed + non-synthetic only), playback steps
  lib/trace/               letter stroke paths (A–Z, a–z), corridor geometry, stroke-progress engine, praise
  lib/phrases/             phrase memory + ranking
  lib/auth/, lib/profile/  AuthBackend interface + demo auth, child profiles, greeting
  lib/cloud/               Supabase auth (magic link + code), SupabaseStorage, SyncedStore (local-first, LWW)
  lib/progress/            tracing progress events
  lib/classroom/           roster + favorite-picture check, turn log + attendance + CSV, inactivity, Local/Supabase backends
  lib/ui/                  ink guard (stroke isolation) + deliberate-tap top bar
  lib/confusion/           detector, log, date-range filter, CSV
  lib/signers/             featured signers, ordering, manifest integration, payouts
  components/, pages/      UI
supabase/migrations/      tables, RLS, admins, kv_put, bloom-media bucket policies
sign-library/manifest.json clip manifest (ships EMPTY) + `wanted` starter glosses
sign-library/gloss-map.json editable English → ASL gloss map
docs/SIGN_LIBRARY.md       sign source options, license facts, recording spec
docs/SIGNER_PROGRAM.md     featured signer program, session spec, release outline
docs/SUPABASE_SETUP.md     accounts + sync setup walkthrough
docs/CLASSROOM.md          classroom mode, teacher setup, consent, why no biometrics
docs/LANGUAGES.md          spoken languages + sign languages (ASL/LSM/CSL), bilingual order, voices, translation review
docs/PWA.md                install on iPhone/Android, service worker rules, site URL for link previews, how to go live
```

**Local-first data.** Everything persists through the tiny async `KVStore` interface
(`get / set / del / keys`). In Supabase mode the app uses `SyncedStore`: IndexedDB on the device first, with changes
pushed about a second later to Supabase (`family_kv` per parent, `org_kv` for admin-published content, and photos and clips in the
private `bloom-media` bucket). Data is pulled and merged on sign-in. Conflicts resolve **last-write-wins by `updated_at`**, per key.
Practice history is append-only, so it never conflicts. Details and caveats: [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md#how-syncing-works-plain-language).

**Top bar and writing areas.** Every action button (nav, account, the parent keyboard, and each page's tools such as
crayons, Clear, word picker, Next) lives in one fixed top bar. Top-bar controls fire only on a deliberate tap (pointer down
and up on the same control; keyboard works as usual). Tracing and Homework canvases sit in their own button-free region
below the bar with a dead-zone gap. They use `touch-action: none` and pointer capture, track one stroke at a time (palms and
extra fingers are ignored), block long-press menus, selection and scroll/zoom, and disable the whole bar while a stroke is
in progress and briefly after it (`src/lib/ui/inkGuard.ts`, `useInkPointer`, `useDeliberateTaps`, `InkRegion`).

**Auth.** Supabase mode: `signInWithOtp` sends a magic link that also includes a 6-digit code, for signing in on another device. There is
no on-screen link. Demo mode (no env vars): `LocalMagicLinkAuth` simulates sign-in in the browser, provides no security,
and the UI labels it everywhere. **Admin pages** (sign library, signers, payouts) require a row in the `admins`
table. The UI guards and the database RLS both enforce it. Review and Settings require a signed-in parent and only ever show that
parent's own data.

## Sign library plan (summary, full detail in `docs/SIGN_LIBRARY.md`)

* **Recommended:** record Deaf / native ASL signers under a written release (1080p, 30 fps, plain background,
  one gloss per clip, `<GLOSS>__<signerId>__v<take>.mp4`). Start with the ~35 core signs + 26 letters listed in
  `manifest.json → wanted`. The featured-signer program (`docs/SIGNER_PROGRAM.md`) is how those recordings
  get made, credited, and tracked.
* **ASL-LEX:** data is CC BY 4.0 (use it to pick first words). Its videos are © ASL-LEX.org, so permission
  is needed.
* **ASL Signbank:** CC BY-NC-SA 4.0. Ask before use, since Bloom has a paid tier.
* **Lifeprint/ASLU and Handspeak:** no use in apps without written permission (Lifeprint forbids it outright).
* **SignASL:** an aggregator with no blanket license.
* **Avatars** (JASigning/SiGML, Signapse, Sign-Speak): not used. Signapse's own FAQ says its output is
  AI-generated with no human QA.

## Featured signers are volunteers

See `docs/SIGNER_PROGRAM.md`. Clips from a signer enter the sign library only once their release is marked
**signed**, and play only once a Deaf reviewer marks them **verified**. The payouts page is a
**record-keeping tool only**, with no payment integration.

Signers record as volunteers. Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs.

> **Handle the talent / video release with the board** (and counsel as needed) before any recording session.
> The release outline in `SIGNER_PROGRAM.md` is a starting point, not legal advice.

## Roadmap

1. **Record the starter sign library** with volunteer Deaf signers (first featured-signer sessions), then Deaf
   review, then `verified: true`. Today no sign clips ship, so every sign shows "Sign clip needed" plus
   fingerspelling letter cards.
2. ~~Real auth + backend~~ Done: Supabase Auth, sync, RLS and admin roles. Next: finer-grained phrase merge
   (per-phrase counters), a server-side signer play counter, and inviting a second parent to the same family.
3. Host clips on a CDN. Move featured-signer session videos off-device.
4. Deaf review of `gloss-map.json` and phrase-level clips (`PHRASE-…`) for common questions.
5. Original static handshape diagrams for A–Z (still images, Deaf-reviewed) as a fingerspelling fallback.
6. Grant report view: per-child progress over a quarter (phrases used, confusion trend, words traced).
7. PWA / offline install for tablets. Spanish voice and phrases.
8. Usability testing with families, schools, and speech therapists. Tune confusion thresholds.

### Unit: Danger & Safety (planned)

For kids with Down syndrome who may not instinctively recognize hazards. It uses the same three-part format
as the rest of Bloom With Me: **voice**, **sign video** and **picture**, all at the same time.

**Danger words and their safe partners**

| Danger word | Safe partner |
|---|---|
| hot | cold |
| sharp | soft or smooth |
| poison | safe to eat |
| don't touch | okay to touch |
| stop | go |
| danger | safe |
| street / cars | sidewalk / hold hands |
| fire | water |
| medicine (grown-up only) | ask a grown-up |

**Emergency words:** help, hurt, 911, call a grown-up, lost, my name, my phone number. For "my name" and
"my phone number", the practice is saying and signing their own name and phone number.

**Visuals and sound**
- Calm, clear, friendly pictures. No scary images, blood, crying faces or alarm sounds.
- The danger card has a soft red border and a gentle "uh-oh" tone.
- The safe partner card has a green border and a smile.

**Sign videos:** real, licensed signers only. No AI-generated signing.

**Possible activities**
- Danger or safe sorting game
- "Stop!" practice
- A matching game for each danger word and its safe partner
- Caregiver tips

## License

Code © Ricardo Robles / Bloom. All rights reserved until a license is chosen. Sign clips belong to their
signers under their releases.
