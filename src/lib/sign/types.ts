import type { SignLanguageCode } from '../i18n/languages'

/** One recorded sign clip. Never generated video: a real person signing one gloss. */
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
  /** Any generated / animated / avatar output. Always refused by the player. */
  synthetic?: boolean
  /** For clips tagged inside a longer session video. */
  startSec?: number
  endSec?: number
}

export interface SignManifest {
  version: number
  clips: SignClip[]
  wanted: string[]
}
