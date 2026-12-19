import type { SignLanguageCode } from '../i18n/languages'

/** Where an avatar-performed clip came from. Required for it to play. */
export interface AvatarProvenance {
  /** One of the four built-in avatar ids (src/lib/sign/avatars.ts). */
  avatarId: string
  /** Ricardo Robles's own filmed hand clip this avatar video was made from (file name, path or URL). */
  sourceClip: string
  /** true when the clip already shows the avatar's head/face (e.g. the boy's sideways D). The sign square then skips the added face circle, so the face is not shown twice. */
  showsHead?: boolean
}

/** One recorded sign clip: a real person signing one gloss, or (only for the four built-in avatars) an avatar-performed copy of Ricardo's own hand clip. */
export interface SignClip {
  /** Concept id, shared across sign languages (APPLE, FS-A). The clip id is `${signLanguage}:${gloss}`. */
  gloss: string
  /** Which sign language this clip is in. Missing = ASL (the original library). Never shown for another language. */
  signLanguage?: SignLanguageCode
  /** The sign's own name in its language, for reviewers (e.g. MANZANA for LSM:APPLE). */
  nativeGloss?: string
  /** URL (manifest) or object URL (local upload). */
  videoUrl: string
  signer: string
  signerId?: string
  /** e.g. "Bloom talent release v1 (signed 2026-12-01)" or "CC BY 4.0". */
  license: string
  /** Where the clip came from: "Bloom recording session", "Featured signer: ...", a URL. */
  source: string
  /** true only after a Deaf/native reviewer OF THIS CLIP'S SIGN LANGUAGE approved it. */
  verified: boolean
  /** 'diagram' = an original, clearly labeled static handshape image (videoUrl points to the image). */
  kind?: 'word' | 'phrase' | 'fingerspell' | 'diagram'
  /** Any generated / animated / avatar output. Refused by the player unless `avatar` names one of the four built-in avatars with a source hand clip. */
  synthetic?: boolean
  /** Set only on avatar-performed clips. Allowed for the four built-in avatars and only with a source clip. */
  avatar?: AvatarProvenance
  /** For clips tagged inside a longer session video. */
  startSec?: number
  endSec?: number
}

export interface SignManifest {
  version: number
  clips: SignClip[]
  wanted: string[]
}
