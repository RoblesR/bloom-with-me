import type { SignLanguageCode } from '../i18n/languages'
export type ReleaseStatus = 'not-sent' | 'sent' | 'signed' | 'withdrawn'

export interface SocialLink { label: string; url: string }

export type BonusRule =
  | { kind: 'none' }
  /** $amount for each clip of theirs marked verified during the pay period. */
  | { kind: 'per-verified-clip'; amount: number }
  /** $amount per 100 plays of their clips in the app during the pay period. */
  | { kind: 'per-100-uses'; amount: number }

export interface FeaturedSigner {
  id: string
  name: string
  bio: string
  photo?: Blob
  /** One of the four built-in avatar ids (src/lib/sign/avatars.ts). Shown when there is no photo, or instead of one. */
  avatarId?: string
  links: SocialLink[]
  /** Deaf / hard of hearing / CODA / hearing, in the signer's own words. Shown only if shareIdentity. */
  identity?: string
  shareIdentity: boolean
  release: { status: ReleaseStatus; version?: string; signedOn?: string }
  /** Shown on the public "Meet our signers" page. */
  published: boolean
  hourlyRate: number
  bonusRule: BonusRule
  createdAt: number
}

/** A gloss/phrase clip cut from a session: either a time range in the session video or its own file. */
export interface SessionClip {
  id: string
  gloss: string
  /** Sign language of this clip (default ASL). LSM, CSL... have their own alphabets and handshapes. */
  signLanguage?: SignLanguageCode
  english: string
  startSec?: number
  endSec?: number
  file?: Blob
  verified: boolean
  createdAt: number
  verifiedAt?: number
}

export interface SignerSession {
  id: string
  signerId: string
  title: string
  description: string
  /** YYYY-MM-DD */
  date: string
  hours: number
  video?: Blob
  videoUrl?: string
  clips: SessionClip[]
  createdAt: number
}

export interface PayoutEntry {
  id: string
  signerId: string
  /** YYYY-MM-DD */
  date: string
  hours: number
  /** Rate snapshot at the time of logging. */
  rate: number
  sessionId?: string
  /** Optional manual bonus on this entry. */
  bonus?: number
  note?: string
}
