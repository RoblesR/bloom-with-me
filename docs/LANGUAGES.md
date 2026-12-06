# Spoken languages and sign languages (bilingual mode)

Bloom can speak in **one or two spoken languages**. For now the sign language shown is **ASL only**,
even when two spoken languages are on. Matching signs to each spoken / heritage language (English = ASL,
Spanish = LSM, Chinese = CSL) is built and kept behind the `SIGN_LANGUAGE_FOLLOWS_SPOKEN` flag in
`src/lib/i18n/languages.ts` (currently `false`). Flip that flag to turn heritage signing back on.

The table below is the planned pairing (used when the flag is on). Until then, every sign and fingerspell
step is ASL.

| Spoken language | Code | Sign language shown | Voice tags tried (best first) |
| --- | --- | --- | --- |
| English | `en` | ASL (American Sign Language) | en-US, en-CA, en-GB, en-AU |
| Spanish | `es` | LSM (Lengua de Señas Mexicana, Mexican Sign Language) | es-US, es-MX, es-419, es-ES |
| Mandarin Chinese | `zh` | CSL (Chinese Sign Language, 中国手语) | zh-CN, zh-TW, zh-HK |

LSM is the default for Spanish because most US Spanish-speaking families are of Mexican heritage.

## Choosing languages

- **Top bar, 🗣 chips.** One tap turns a language on or off. Up to two can be on. The one marked ¹ is the
  primary: it always goes first. ⇄ swaps the order. ⋯ opens more options *inside* the top bar (the page moves
  down; nothing floats over the tracing area).
- **Home languages.** On *Who's here?* → *Add or edit children*, each child can have one or two home
  languages. They sync with the child's profile (Supabase, when accounts are on). They are the default pair
  until someone picks on this device, and ⋯ always offers them as a one-tap "Home languages" suggestion. Any
  combination is allowed.
- The picker choice is saved on the device (`localStorage` key `bloom:languages`).

## What is said and signed

**One language on:** everything is said, and signed, in that language only.

**Two languages on (L1, then L2).** For each word (Trace & sign, Homework words, flashcards, featured-signer
flashcards, classroom turns), the WordLoop runs:

1. **Trace:** the child traces each letter. As each letter is finished it is said in L1, then L2 ("B", "be").
   The next letter appears after that.
2. **Fingerspell:** the whole word in ASL, once. (When `SIGN_LANGUAGE_FOLLOWS_SPOKEN` is on: L1's sign
   language, then L2's.)
3. **Praise:** "You just spelled apple, great job!", then "¡Acabas de deletrear apple, buen trabajo!". Both
   come before any word sign. Admins can edit each spoken language's praise line in Settings.
4. **Word sign:** the ASL word sign, once. (When the flag is on: ASL, then LSM or CSL.) LSM/CSL
   "not yet recorded" placeholders are not shown in the WordLoop while the flag is off.
5. **Say the word:** "Apple", then "Manzana".

Then the session **continues in the active language**, the one the child is using now. The Replay button
(top bar) and follow-up prompts use only the active language, until both languages are presented again at the
next word or at "Trace again". The active language changes when the child taps "↻ Español" / "↻ English"
after a word, when the picker is used, or when someone types in a language with the keyboard (Spanish
accents/words, or Chinese characters, are detected).

*Why this order:* it is the order the owner specified (each L2 item right after its L1 item, with both praises
before the sign video). An alternative is per-language blocks (ASL spelling → English praise → ASL sign →
"Apple", then the same in LSM and Spanish), which keeps each sign language next to its own speech. It is a
one-function change in `src/lib/wordloop/wordLoop.ts` (`play()`) if teachers prefer it.

**Talk board and other speech.** A new phrase, a greeting, a classroom call-up and "Done, great job" are said
in L1, then L2. "Say it again", a child's own answer (Yes/No, a choice) and "let's try again" use the active
language. The sign panel plays the phrase in ASL (once, while the flag is off). When the flag is on, it
plays each sign language in turn (ASL, then LSM), each labeled.

Utterances are queued: each waits for the previous one's `onend` (with a timeout fallback for browsers that
never fire it), so two languages never overlap. Any new line interrupts the old queue.

### Choices we made

- **Chinese letter names:** Chinese schools teach the Latin alphabet with English letter names, so the
  Chinese voice reads the letter itself (A, B, C). Spanish uses Spanish letter names in Latin American usage
  (a, be, ce … ve, doble ve, ye).
- **Praise names the word as spelled.** The child traced A-P-P-L-E, so the Spanish praise says "apple". The
  translation ("Manzana") is the word said in step 5. The word sign is currently the ASL clip for the
  concept APPLE (LSM/CSL clips stay in the library for when the flag is turned on).
- **No translation → skip.** If a word or phrase has no saved translation, its L2 slot is **skipped** rather
  than reading English with a Spanish or Chinese voice. The L1 utterance, the praise and both sign slots
  still run. Phrases *typed* in Spanish or Chinese are said in that language only (Bloom does not
  machine-translate).
- **Fingerspelling** currently uses the ASL manual alphabet once, even with two spoken languages. When
  the flag is on, L2 fingerspelling uses that sign language's own manual alphabet clips.

## Signs per language: never borrowed

- Every clip carries a `signLanguage` (`ASL` if missing, for the original library). Clip ids are
  `ASL:FS-A`, `LSM:FS-A`, `CSL:APPLE`. The `gloss` is a concept id shared across languages (APPLE), and
  `nativeGloss` can hold the sign's own name (MANZANA).
- A source asked for LSM only returns LSM clips. **An ASL clip is never shown in place of a missing LSM or
  CSL clip**, and nothing is ever generated. A missing clip shows the labeled placeholder ("LSM clip not yet
  recorded" / "LSM letter clip not yet recorded"). While `SIGN_LANGUAGE_FOLLOWS_SPOKEN` is false, the
  WordLoop does not request LSM/CSL at all, so those placeholders do not appear there.
- The verified-and-licensed rule applies to every sign language. The reviewer must be a Deaf / native
  signer of *that* sign language.
- Admins tag a clip's sign language on **/signs** (upload, and the clips-on-this-device table) and in the
  featured-signer session editor. Coverage is shown per sign language.

## Voices on real devices (limitations)

Speech uses the browser's built-in voices (Web Speech API). What's installed varies:

- **iPad / iPhone (Safari):** Spanish (es-MX, es-ES) and Chinese (zh-CN, zh-TW) voices usually ship with
  iPadOS. Extra or higher-quality voices are under Settings → Accessibility → Spoken Content → Voices. iOS
  only speaks after a tap, which Bloom always has.
- **Chromebook (Chrome OS):** Google voices for Spanish and Chinese are usually present when online. Offline,
  only installed voices work (Settings → Accessibility → Text-to-Speech → Speech engine/voices).
- **Windows / Edge:** the "Online (Natural)" voices cover both. Plain Windows needs language packs.
- **No voice for a language:** its chip shows a red **"no voice"** badge, and ⋯ explains how to add one. Bloom
  still tags the utterance with the language (some browsers fetch a network voice). Otherwise that slot is
  silent while the text shows on the sign panel.

## Translations need native-speaker review

**All Spanish and Chinese text is an original first draft and must be reviewed by native speakers before
launch** (ideally a Mexican-Spanish-speaking educator, and a Mandarin-speaking educator who knows Simplified
characters). Known points to check:

- Gendered Spanish adjectives default to masculine ("¿Estás cansado?"). They could follow the child's
  profile.
- "Yes/No" answers in Chinese are 是 / 不是 (generic). Natural answers depend on the question (饿 / 不饿).
- Vocabulary choices: carro vs. coche, plátano vs. banana, 洗手间 vs. 厕所.

Files: `src/lib/i18n/strings.ts` (app lines, praise, letter names, greetings) and
`src/lib/i18n/translations.ts` (vocabulary and preset phrases).

## Adding a language (e.g. Vietnamese, Arabic, Tagalog, French, Korean, Russian, Polish)

1. `src/lib/i18n/languages.ts`: add an entry with `name`, `nativeName`, `short`, `voiceLangs` (e.g.
   `['vi-VN', 'vi']`) and its sign language. Add the sign language to `SIGN_LANGUAGES` if it's new. Likely
   defaults to discuss with each Deaf community: Vietnamese, one of the Vietnamese sign languages (e.g.
   HCMC/Hanoi); Arabic, depends on the country (no single "Arabic Sign Language"); Tagalog, FSL (Filipino
   Sign Language); French, LSF (France) or LSQ (Québec); Korean, KSL; Russian, RSL; Polish, PJM.
2. `src/lib/i18n/strings.ts`: add the language's `Strings`. TypeScript won't build until every string
   exists.
3. `src/lib/i18n/translations.ts`: add vocabulary and preset phrases (optional; missing ones are skipped).
4. Recruit native signers and Deaf reviewers for the sign language and record its alphabet and core signs
   (see `docs/SIGN_LIBRARY.md`). Until then its sign slots show "not yet recorded".
5. Mark the new translations for native review in this file.

## App (screen) language

Separate from the spoken-language card setting above. The 🌐 button in the top bar opens a menu with
English, Español, 简体中文, Tiếng Việt, Tagalog, 한국어, العربية (right-to-left), Русский, Português and Français.
The choice is saved in `localStorage` under `bloom:ui-lang`, sets `<html lang>` and `dir`, and changes labels at once.

- Strings live in `src/lib/i18n/uiStrings.ts` (English text is the key; a missing entry shows English). Use `const t = useT()` in a component.
- Sign videos and word cards stay ASL/English; an ASL notice shows at login, kids sign-in, child setup and in the menu.
- **All translations are drafts. Have a native speaker review them before launch**, especially anything a parent reads.
- Not yet translated: Settings, Homework, Board and admin screens, error messages (they show English).
