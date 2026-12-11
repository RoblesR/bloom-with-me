# Featured Signer Program

Bloom features real Deaf creators and sign language educators (for example, signers already teaching on TikTok).
They record sessions such as an hour of basic words with flashcards, simple phrases like "Can I pet your dog?",
or pet names. Their tagged clips become sign library content, and they appear on the public **Meet our
signers** page (`/signers`), which can be shared for TikTok and other marketing.

**Our signers are volunteers.** Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs.

> Not legal or tax advice. The talent/video release below should be reviewed with the **board** (and counsel
> where needed) before the first volunteer recording session.

## Signers for every sign language

Bloom now plays signs in ASL, **LSM** (Mexican Sign Language) and **CSL** (Chinese Sign Language), following
the family's spoken languages. Each needs its own featured signers and reviewers:

- **Native LSM signers and Deaf LSM reviewers**, and **native CSL signers and Deaf CSL reviewers**, recruited
  through Deaf community organizations for each language. Same volunteer terms, release and recording spec as ASL.
- **Clip list per language:** the full alphabet (FS-A … FS-Z in that language's manual alphabet) plus all
  core signs in `sign-library/manifest.json → wanted`.
- In the session editor, set **Sign language** on every tagged clip. Changing it resets "verified", because
  a reviewer of the new language must check it. Clips only count for their own language.
- Until a language's clips are recorded and verified, families see "LSM clip not yet recorded". ASL is never
  shown in its place.

## How it works in the app

| Where | What |
|---|---|
| `/admin/signers` | Add or remove signers; reorder them (drag or ↑/↓, order is saved); edit profile, links, optional identity, release status, rate, and bonus rule; attach sessions; tag clips by gloss with start and end times (or upload separate clip files); mark clips verified |
| `/signers` | Public page: published signers with a **signed** release, in admin order, with their sessions |
| `/signers/:id/sessions/:sid` | Flashcards: word plus picture on the front, the signer's clip on the back, with slow mode |
| `/admin/payouts` | Record keeping: sessions logged per signer (date, hours, rate), twice-monthly periods, optional bonus, CSV |

**Manifest integration.** `signerClipsToManifest()` turns each tagged clip into a sign library entry
(`gloss`, `videoUrl`, `signer`, `signerId`, `license: "Bloom talent release vN (signed DATE)"`, `source`,
`verified`, `startSec`, `endSec`). `FeaturedSignerSource` registers it with the SignSource pipeline, so the
talk board, tracing, and flashcards use it automatically. Clips are excluded unless the signer's release
status is **signed**. Withdrawing a release removes their clips from playback right away. Only clips that
a Deaf reviewer marked **verified** play on the talk board and in tracing (see `SIGN_LIBRARY.md`).

**Identity** (Deaf / hard of hearing / CODA / hearing) is optional, written in the signer's own words, and
shown only if they tick "chose to share this publicly".

## Volunteers (no pay)

Signers give their time as volunteers. Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs.

Thank you to every signer who shares their language and their time with our kids. We credit each signer and
celebrate them on the **Meet our signers** page.

*The admin pages still have hourly rate, bonus and payout fields from the earlier paid plan. They are
internal record keeping only and are not part of the volunteer program.*

## Session recording spec

Same technical spec as `SIGN_LIBRARY.md` → *Recording spec*, plus:

1. **Before the session:** release signed, word/phrase list agreed (start from `sign-library/manifest.json`
   → `wanted`), and a target of about 40 to 60 glosses per hour.
2. **Setup:** landscape 1080p at 30 fps, plain matte background, solid top, soft even front light, camera at
   chest height. Frame from above the head to the waist with elbows in frame.
3. **For each item:** show the flashcard to camera (optional), pause in the rest pose, sign once at natural
   speed, then rest again. Repeat 2 or 3 takes. Say or sign the gloss name between items so tagging is easy.
4. **Phrases:** sign as a natural ASL phrase. Don't sign word by word in English order (e.g. *DOG YOUR, ME
   PET CAN?* with raised eyebrows). Tag phrases as `PHRASE-…` glosses.
5. **Fingerspelling:** one clip per letter (`FS-A` … `FS-Z`), palm facing camera, hand held steady about 1 s.
6. **After:** upload the session video, tag each clip (gloss, English, start/end seconds), and have a Deaf
   reviewer (not the same signer) mark clips verified. Thank the signer for volunteering.
7. **Kids' pace:** natural speed is right. The app has 0.75x and 0.5x slow modes, so signers shouldn't
   exaggerate or slow down artificially.

## Talent / video release: outline

1. **Parties:** Bloom (nonprofit), the signer (legal name and display name), date.
2. **Work:** sessions recorded for Bloom With Me, plus any marketing clips.
3. **Grant of rights:** use of the recordings and the signer's name, image, voice, and likeness in the app,
   website, social media (including TikTok), grant applications, and impact reports. State the term,
   territory, media, and whether the grant is exclusive.
4. **Commercial context, disclosed plainly:** the app is free for people who join the Bloom program.
   Schools outside the program pay for access. Bloom may use clips in marketing.
5. **Edits:** Bloom may trim clips into individual signs and slow down playback. It may not alter
   handshapes or facial grammar, create synthetic or AI-generated likenesses, or train generative models on
   the signer's recordings without separate written consent.
6. **Credit:** how the signer is credited, and links to their channels.
7. **Optional identity disclosure:** what the signer chooses to share, revocable at any time.
8. **Volunteering:** the signer records as a volunteer, with no pay. State it warmly: "Donate your time and be part of the empowerment of innovation for kids with Down syndrome, autism, mute, and similar needs."
9. **Review and withdrawal:** the signer may review their clips. They may withdraw consent for future use
   with N days' notice, and the agreement says what happens to copies already distributed.
10. **Minors:** no one under 18 records without a parent or guardian co-signature.
11. **Warranties and liability:** standard. Have counsel or the treasurer review.
12. **Signatures** and a countersigned copy for the signer. Store the signed copy with the board secretary.
    Record the version and date in the app (release status = signed).
