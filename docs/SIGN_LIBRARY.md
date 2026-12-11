# Sign library plan

**Bottom line:** Bloom With Me never uses generative video for signs. Every sign is a real recording of a
person signing one gloss (or, later, an avatar driven by verified sign notation). Generative video models
produced wrong handshapes in an earlier version (a person touching their face instead of signing), and no
text-to-video model reliably produces correct ASL.

License facts below were read from each source's own page on 2026-11-29. Re-check them before relying on
them, and get anything that says "permission" in writing.

## How it works in the app

```
English phrase ──toGloss()──▶ gloss sequence ──SignSource.resolve()──▶ real clips, played back-to-back
   "Are you hungry?"           YOU HUNGRY (eyebrows up)       manifest / featured signers / local uploads
```

* `sign-library/gloss-map.json` is the editable English-to-gloss map (phrases, words, dropped words, WH words).
  It is a simple helper, not a translator. A Deaf ASL reviewer should approve every phrase that ships.
* `sign-library/manifest.json` lists clips (`gloss`, `videoUrl`, `signer`, `signerId`, `license`, `source`,
  `verified`, `kind`) and the `wanted` list of starter glosses. **It ships empty**: no third-party clips are
  bundled.
* `src/lib/sign/signSource.ts` combines sources: clips uploaded on the device (`/signs` page), featured
  signer session clips, and the manifest. A verified clip wins over an unverified one.
* A missing clip shows **"Sign clip needed"** and fingerspells the word. A missing letter clip shows a big
  letter card labeled "letter clip needed". Nothing is ever faked.
* Slow mode: 1x, 0.75x (default), 0.5x, using the video's `playbackRate`.
* Tracing: each traced letter plays its `FS-<LETTER>` clip, then the app says "You just spelled apple, great
  job!", then plays the full-word sign.

## One library per sign language (ASL, LSM, CSL)

Bloom's spoken languages each have a sign language: English = **ASL**, Spanish = **LSM** (Lengua de Señas
Mexicana), Chinese = **CSL** (Chinese Sign Language). They are **different languages**. LSM and CSL have
their own manual alphabets and handshapes, their own vocabulary and their own grammar. They are not "ASL
with other words".

- Every clip is tagged with its sign language; ids look like `ASL:FS-A`, `LSM:FS-A`, `CSL:APPLE`. The gloss
  is a shared concept id, and `nativeGloss` may hold the sign's own name (e.g. MANZANA).
- The app never shows a clip from one sign language for another. A missing LSM/CSL clip shows "LSM clip
  not yet recorded", never the ASL clip, and nothing is ever generated or animated.
- The same rules apply to every language: real recordings only, a signed release or license, and
  `verified: true` only after a **Deaf / native reviewer of that sign language** approved the clip.

**Needed per sign language (LSM and CSL now; any future one later):**

1. **Native signers** of that sign language (Deaf signers first; CODAs or certified fluent signers otherwise).
2. **Deaf reviewers** of that sign language to verify every clip. An ASL reviewer can't verify LSM or CSL.
3. **The clip list:** the full manual alphabet (FS-A … FS-Z in that language's alphabet; CSL also has its
   pinyin-based manual alphabet) **plus every core sign** in `sign-library/manifest.json → wanted`
   (HUNGRY, THIRSTY, BATHROOM … APPLE, TIME), recorded in that language.
4. Tag each clip's sign language on **/signs** (upload or the clips table) or in the featured-signer session
   editor. Coverage on /signs is shown per sign language.

Bilingual sequencing and translations: `docs/LANGUAGES.md`.

## Options compared

| Option | What you get | License (from the source) | Can Bloom ship it? | Cost stated by source |
|---|---|---|---|---|
| **Record Deaf / native ASL signers yourself** (recommended) | Exactly the words and phrases you need, kid-paced, consistent look, signers you can credit and thank | You own it under your talent/video release | **Yes**, with a signed release | Volunteer time. Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs. (see `SIGNER_PROGRAM.md`) |
| ASL Signbank (Haskins / UConn / Gallaudet) | About 3,700 ID-glossed signs on a teal background | Content is **CC BY-NC-SA 4.0**. Commercial reuse is only allowed for a small share of a published work, and draft (non-teal) videos must not be used | Only under non-commercial terms, so **ask permission** because Bloom has a paid tier. ShareAlike applies | Free (non-commercial) |
| ASL-LEX 2.0 | Lexical data for about 2,700 signs (frequency, iconicity, phonology) | Database and visualization are **CC BY 4.0**, *excluding sign reference videos*, which are "© ASL-LEX.org" | **Data: yes**, with credit (good for picking first words). **Videos: no**, without permission | Free (data) |
| Lifeprint / ASL University (Dr. Bill Vicars) | Large curriculum and video dictionary | Explicitly forbids use in any app, including free and grant-funded ones: "Do NOT use my materials to create an app -- even if it is a free app." It also asks people not to request permission for apps | **No** | Only cited deal: a walled paid online course licensed Levels 1 to 3 at **$9,995 per level** |
| Handspeak (Jolanta Lapiak) | Native-signer dictionary | "Users may not reproduce, republish, distribute, or otherwise use any content from the Site without prior written permission." Personal, non-commercial access only. AI/ML use is prohibited | **No**, without written permission | Not stated |
| SignASL.org | Aggregator of about 40,000 videos by 150+ signers | No blanket license. Videos come from StartASL, SMARTSign, ASL Signbank, SignSchool, and many other sources, each with its own rights | **No.** Rights would have to be cleared per source | Not stated |
| JASigning / CWASA (SiGML avatar, UEA) | Avatar that plays signs from HamNoSys/SiGML notation | Software is "Available under the Creative Commons BY-SA License" | **Possibly.** The software is open, but every sign must be hand-notated and checked by Deaf reviewers, and the avatar's ASL quality is limited | Free software; the cost is notation labor |
| Commercial signing avatars: Signapse SignStream API | Text in, AI "digital signer" video out (ASL/BSL) | Commercial API. Signapse's own FAQ says output is "entirely AI-generated, with no human grammar checking or quality assurance" and "not suitable for formal, legal, or official use" | **Not for core signs.** This is generative video, the very approach this app rejects | Reported $2.00/min (up to 200 min/mo), $1.75 (up to 1,000), $1.50 (up to 4,000) |
| Commercial signing avatars: Sign-Speak API | `POST /produce-sign` returns an MP4 of an avatar signing English text | Commercial API terms | Only after Deaf review of every phrase. Still synthetic | Billed per second of input. Rates are only visible in their portal |

### Sources
* ASL Signbank copyright: https://aslsignbank.haskins.yale.edu/about/copyright/ and conditions: https://aslsignbank.com/about/conditions/
* ASL-LEX license: https://asl-lex.org/download.html
* Lifeprint permissions: https://www.lifeprint.com/asl101/pages-layout/permission.htm
* Handspeak terms: https://www.handspeak.com/info/index.php?info=terms
* SignASL sources: https://www.signasl.org/about
* JASigning / CWASA: https://vhg.cmp.uea.ac.uk/tech/jas/vhg2024/
* Signapse SignStream API FAQ: https://www.signapse.ai/signstream-api (pricing reported at https://www.novaracg.com/2026/09/11/where-we-have-control-signapse-signstream-and-ai-signing/)
* Sign-Speak API: https://app.theneo.io/sign-speak/sign-speak-api/api-specifications/asl-production

## Recommendation

1. **Record your own library with Deaf / native ASL signers** under a written release, starting with the
   `wanted` list in `manifest.json` (about 35 core signs plus the 26 fingerspelling letters). That replaces the
   quoted $10k rebuild with a few volunteer recording sessions, and the clips belong to Bloom.
2. Use **ASL-LEX data (CC BY 4.0)** to choose high-frequency, early-acquired signs first. Credit it as asked.
3. Email the ASL Signbank team about non-commercial or nonprofit use if you want reference clips before
   recording. Until they reply in writing, don't ship their videos.
4. Treat avatars as a later experiment, never as the default. Any avatar output must pass Deaf review.

## Recording spec (one gloss per clip)

* **Signer:** Deaf or native/fluent ASL signer, a volunteer, credited. Have a second Deaf reviewer approve each
  clip, then set `verified: true`.
* **Framing:** landscape 16:9, or 4:3 if cropping later. Frame from the top of the head (with a hand's width
  above) to the waist, with elbows fully in frame in both directions. Camera at chest height, straight on.
* **Background and clothing:** plain, matte, solid background (sage `#6E8F62` or neutral gray). Solid
  dark top with no patterns, logos, or text, contrasting with skin tone. No rings, watches, or bracelets.
  Nails short and neutral.
* **Lighting:** soft, even, front light (two softboxes at 45°), with no shadows on the hands or face.
  Facial expressions matter, since they are grammar in ASL.
* **Video:** 1080p, **30 fps** (60 fps optional for slow-motion clarity), shutter 1/60 or faster to avoid
  motion blur. Locked exposure and white balance. No audio needed.
* **Timing:** start and end each clip in the same neutral rest pose (hands down), about 0.5 s before and
  after. Sign at natural speed. The app slows clips to 0.75x or 0.5x itself. Record 2 or 3 takes and keep the
  best.
* **One gloss per clip.** Record full phrases as separate clips too (e.g. `PHRASE-ARE-YOU-HUNGRY`) when the
  phrase grammar differs from the individual signs back-to-back.
* **Naming:** `<GLOSS>__<signerId>__v<take>.mp4`, e.g. `HUNGRY__s-maria__v2.mp4`, `FS-A__s-maria__v1.mp4`,
  `PHRASE-ARE-YOU-HUNGRY__s-maria__v1.mp4`. Glosses are UPPERCASE with hyphens.
* **Export:** H.264 MP4, about 2 to 4 Mbps, trimmed, plus a poster frame JPG. Add one manifest entry per clip.

## Consent / release form outline

(Summary only. Have counsel or the board review it before use. Full outline in `SIGNER_PROGRAM.md`.)

1. Parties, project (Bloom With Me / Bloom nonprofit), date.
2. Grant of rights: recordings, name, image, and likeness, for use in the app, website, and marketing, and in
   grant reports. Term and territory. Whether use is exclusive.
3. Commercial use: say clearly that the app has a paid tier and takes donations (the issue Lifeprint raises).
4. Credit: how the signer is named, and their choice to be credited or not.
5. Volunteering: the signer records as a volunteer, with no pay. "Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs."
6. Right to review clips and withdraw future use, plus what happens to clips already distributed.
7. Optional, self-identified details (Deaf/HoH/CODA/hearing). Shared only if the signer chooses.
8. Minors: no minors as signers without a parent or guardian signature.
9. Signatures, plus a copy for the signer.
