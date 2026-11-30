/** One recorded sign clip. Never generated video: a real person signing one gloss. */
export interface SignClip {
  gloss: string
  /** URL (manifest) or object URL (local upload). */
  videoUrl: string
  signer: string
  signerId?: string
  /** e.g. "Bloom talent release v1 (signed 2026-12-01)" or "CC BY 4.0". */
  license: string
  /** Where the clip came from: "Bloom recording session", "Featured signer: ...", a URL. */
  source: string
  /** true only after a Deaf/native ASL reviewer approved this clip. */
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
