import manifestJson from '../../../sign-library/manifest.json'
import { getStore } from '../storage/store'
import { AVATAR_MANIFEST, getAvatar, isBuiltInAvatarId } from './avatars'
import { FamilySignSource, isHiddenByFamily } from './familyClips'
import { fingerspellLetters, normalizeGloss, toGloss, type GlossResult, type GlossToken } from './gloss'
import type { SignClip, SignManifest } from './types'
import { DEFAULT_SIGN_LANGUAGE, isSignLanguage, type SignLanguageCode } from '../i18n/languages'

/** Anything that can turn a gloss into a real recorded clip in one sign language. */
/** Playback preferences for one student. */
export interface ResolveOptions {
  /** The student's chosen avatar: when several avatar clips could play, this avatar's clip is picked first. Never overrides a real clip. */
  avatarId?: string | null
}

export interface SignSource {
  readonly id: string
  /** Only clips in `signLanguage` (default ASL) are returned: never a clip from another sign language. */
  resolve(gloss: string, signLanguage?: SignLanguageCode, opts?: ResolveOptions): Promise<SignClip | null>
  list(): Promise<SignClip[]>
}

export const clipSignLanguage = (c: Pick<SignClip, 'signLanguage'>): SignLanguageCode => c.signLanguage ?? DEFAULT_SIGN_LANGUAGE
/** Clip id: ASL:FS-A, LSM:FS-A, CSL:APPLE. */
export const clipId = (signLanguage: SignLanguageCode, gloss: string) => `${signLanguage}:${normalizeGloss(gloss)}`
/** "LSM:FS-A" -> { LSM, FS-A }; a bare gloss uses `fallback`. */
export function parseClipId(id: string, fallback: SignLanguageCode = DEFAULT_SIGN_LANGUAGE): { signLanguage: SignLanguageCode; gloss: string } {
  const m = /^([A-Za-z]+):(.+)$/.exec(id.trim())
  if (m && isSignLanguage(m[1].toUpperCase())) return { signLanguage: m[1].toUpperCase() as SignLanguageCode, gloss: normalizeGloss(m[2]) }
  return { signLanguage: fallback, gloss: normalizeGloss(id) }
}

export const MANIFEST = manifestJson as unknown as SignManifest

/** Clips declared in sign-library/manifest.json (or any manifest object). */
export class ManifestSignSource implements SignSource {
  readonly id: string
  private byGloss = new Map<string, SignClip[]>()
  private manifest: SignManifest
  constructor(manifest: SignManifest = MANIFEST, id = 'manifest') {
    this.id = id
    this.manifest = manifest
    for (const c of manifest.clips) {
      const k = clipId(clipSignLanguage(c), c.gloss)
      this.byGloss.set(k, [...(this.byGloss.get(k) ?? []), c])
    }
  }
  async resolve(gloss: string, signLanguage?: SignLanguageCode, opts?: ResolveOptions) {
    const id = parseClipId(gloss, signLanguage)
    const all = this.byGloss.get(clipId(id.signLanguage, id.gloss)) ?? []
    return pickBestClip(all, opts?.avatarId)
  }
  async list() { return [...this.manifest.clips] }
}

/** Clips a parent/admin recorded and uploaded on this device (IndexedDB). */
export interface StoredClip extends Omit<SignClip, 'videoUrl'> { blob: Blob; uploadedAt: number; /** Saved clips lock. The server (org_clip_lock trigger) is what really enforces it. */ locked?: boolean }
const CLIP_PREFIX = 'clip:'
/** ASL keeps its original keys (clip:FS-A) so existing uploads still work; others are clip:LSM:FS-A. */
const localKey = (gloss: string, signLanguage: SignLanguageCode = DEFAULT_SIGN_LANGUAGE) =>
  CLIP_PREFIX + (signLanguage === DEFAULT_SIGN_LANGUAGE ? normalizeGloss(gloss) : clipId(signLanguage, gloss))

/** Thrown when a locked clip is changed by someone who may not unlock it. */
export class ClipLockedError extends Error {
  readonly gloss: string
  readonly signLanguage: SignLanguageCode
  constructor(gloss: string, signLanguage: SignLanguageCode) {
    super(`The ${signLanguage} clip for ${gloss} is locked. Only the Bloom admin can unlock or replace it.`)
    this.name = 'ClipLockedError'
    this.gloss = gloss
    this.signLanguage = signLanguage
  }
}
export interface ClipWriteOptions {
  /** True only for an admin the server has just confirmed may unlock clips. */
  unlocker?: boolean
}

/** The storage key a clip syncs under (e.g. clip:APPLE, clip:LSM:FS-A). */
export const clipStorageKey = (gloss: string, signLanguage?: SignLanguageCode) => localKey(gloss, signLanguage)
/** A clip that exists on this device is locked unless it was explicitly left unlocked. */
export const isClipLocked = (c: Pick<StoredClip, 'locked'> | null | undefined) => !!c && c.locked !== false
export async function getLocalClip(gloss: string, signLanguage?: SignLanguageCode) {
  return getStore().get<StoredClip>(localKey(gloss, signLanguage))
}

/** Saving a clip locks it automatically. Replacing a locked clip needs `unlocker`. */
export async function saveLocalClip(clip: Omit<StoredClip, 'uploadedAt' | 'locked'>, opts: ClipWriteOptions = {}) {
  const gloss = normalizeGloss(clip.gloss)
  const signLanguage = clipSignLanguage(clip)
  const existing = await getLocalClip(gloss, signLanguage)
  if (isClipLocked(existing) && !opts.unlocker) throw new ClipLockedError(gloss, signLanguage)
  await getStore().set<StoredClip>(localKey(gloss, signLanguage), { ...clip, gloss, signLanguage, uploadedAt: Date.now(), locked: true })
}
export async function deleteLocalClip(gloss: string, signLanguage?: SignLanguageCode, opts: ClipWriteOptions = {}) {
  const existing = await getLocalClip(gloss, signLanguage)
  if (isClipLocked(existing) && !opts.unlocker) throw new ClipLockedError(normalizeGloss(gloss), signLanguage ?? DEFAULT_SIGN_LANGUAGE)
  await getStore().del(localKey(gloss, signLanguage))
}
export async function listLocalClips(): Promise<StoredClip[]> {
  const store = getStore()
  const keys = await store.keys(CLIP_PREFIX)
  return (await Promise.all(keys.map((k) => store.get<StoredClip>(k)))).filter(Boolean) as StoredClip[]
}

function toObjectUrl(blob: Blob): string {
  return typeof URL !== 'undefined' && 'createObjectURL' in URL ? URL.createObjectURL(blob) : 'blob:local'
}

export class LocalUploadSignSource implements SignSource {
  readonly id = 'local-uploads'
  private urls = new Map<string, string>()
  async resolve(gloss: string, signLanguage?: SignLanguageCode) {
    const id = parseClipId(gloss, signLanguage)
    const c = await getStore().get<StoredClip>(localKey(id.gloss, id.signLanguage))
    if (!c || clipSignLanguage(c) !== id.signLanguage) return null
    const k = clipId(id.signLanguage, c.gloss)
    const url = this.urls.get(k) ?? toObjectUrl(c.blob)
    this.urls.set(k, url)
    const { blob: _blob, uploadedAt: _u, ...rest } = c
    return { ...rest, signLanguage: id.signLanguage, videoUrl: url }
  }
  async list() {
    const clips = await listLocalClips()
    return Promise.all(clips.map(async (c) => (await this.resolve(c.gloss, clipSignLanguage(c)))!))
  }
}

/** Avatar-performed clips (sign-library/avatar-clips.json). Only played when the policy allows them. */
export const avatarManifestSource = () => new ManifestSignSource(AVATAR_MANIFEST, 'avatar-manifest')

/**
 * Fallback order for one gloss: 1) a playable real recording (verified, licensed), 2) a playable avatar-performed clip
 * (one of the four built-in avatars, made from Ricardo's own hand clip), 3) any other verified clip (the policy will
 * still refuse it), 4) anything else. Real recordings always win over avatar clips.
 * Among playable avatar clips, the one by `preferAvatarId` (the student's chosen avatar) comes first.
 */
export function pickBestClip(clips: SignClip[], preferAvatarId?: string | null): SignClip | null {
  // A chosen avatar only ever plays that avatar's own clips. Never borrow another signer's clip as a silent fallback.
  const pool = preferAvatarId ? clips.filter((c) => !c.avatar || c.avatar.avatarId === preferAvatarId) : clips
  const rank = (c: SignClip) => { const ok = refusalReason(c) === null; return ok && !c.avatar ? 0 : ok ? (preferAvatarId && c.avatar?.avatarId === preferAvatarId ? 1 : 1.5) : c.verified ? 2 : 3 }
  let best: SignClip | null = null
  for (const c of pool) if (!best || rank(c) < rank(best)) best = c
  return best
}

/** Tries each source in order; prefers a real verified clip, then an avatar-performed clip, over anything unverified. */
export class CompositeSignSource implements SignSource {
  readonly id = 'composite'
  sources: SignSource[]
  constructor(sources: SignSource[]) { this.sources = sources }
  async resolve(gloss: string, signLanguage?: SignLanguageCode, opts?: ResolveOptions) {
    const id = parseClipId(gloss, signLanguage)
    // A family's own override comes first: its recording replaces the library clip, and "hidden" removes it for this family only.
    for (const s of this.sources) {
      if (s.id !== 'family-overrides') continue
      const o = await s.resolve(id.gloss, id.signLanguage)
      if (o) return isHiddenByFamily(o) ? null : o
    }
    const found = ((await Promise.all(this.sources.filter((s) => s.id !== 'family-overrides').map((s) => s.resolve(id.gloss, id.signLanguage, opts)))).filter(Boolean) as SignClip[])
      .filter((c) => clipSignLanguage(c) === id.signLanguage) // belt and braces: never cross sign languages
    return pickBestClip(found, opts?.avatarId)
  }
  async list() { return (await Promise.all(this.sources.map((s) => s.list()))).flat() }
}

/** Extra sources (e.g. featured signer clips) register here. */
const extraSources: SignSource[] = []
export function registerSignSource(source: SignSource) {
  if (!extraSources.some((s) => s.id === source.id)) extraSources.push(source)
}
export function defaultSignSource(): SignSource {
  return new CompositeSignSource([new FamilySignSource(), new LocalUploadSignSource(), ...extraSources, new ManifestSignSource(), avatarManifestSource()])
}

/**
 * Playback policy. A clip plays only if it is a real recording (or an original static diagram) that a reviewer
 * verified and that carries a license/release. One exception, set by the owner: an avatar-performed clip plays when
 * it is tied to one of the four built-in Bloom avatars AND names Ricardo's own source hand clip. Any other generated,
 * animated or avatar signing is refused. The app has no signing-character renderer: avatar signs are plain videos.
 */
export type RefusalReason = 'unverified' | 'unlicensed' | 'synthetic' | 'no-media' | 'no-source'
export function refusalReason(clip: SignClip): RefusalReason | null {
  if (clip.avatar) {
    // Avatar-performed: only the four built-in avatars, and only with provenance back to Ricardo's hand clip.
    if (!isBuiltInAvatarId(clip.avatar.avatarId) || !getAvatar(clip.avatar.avatarId)) return 'synthetic'
    if (clip.signerId && clip.signerId !== clip.avatar.avatarId) return 'synthetic'
    if (!clip.avatar.sourceClip?.trim()) return 'no-source'
  } else if (clip.synthetic) return 'synthetic'
  if (!clip.videoUrl?.trim()) return 'no-media'
  if (!clip.license?.trim()) return 'unlicensed'
  if (clip.verified !== true) return 'unverified'
  return null
}
export const isPlayable = (clip: SignClip | null | undefined): clip is SignClip => !!clip && refusalReason(clip) === null

export type PlaybackItem =
  | { type: 'clip'; token: GlossToken; clip: SignClip }
  /** No clip for this gloss: fingerspell it, and say plainly that a clip is needed. */
  | { type: 'fingerspell'; token: GlossToken; letters: { letter: string; clip: SignClip | null }[]; clipNeeded: true }
  /** Non-ASL sign language with no clip for this concept: a "not yet recorded" placeholder (no fingerspelling of English). */
  | { type: 'missing'; token: GlossToken; signLanguage: SignLanguageCode }

export interface SignPlan {
  gloss: GlossResult
  items: PlaybackItem[]
  /** Glosses with no playable clip. */
  missing: string[]
  /** Glosses that have a clip, but it was refused (e.g. waiting for Deaf review). */
  refused: { gloss: string; reason: RefusalReason }[]
}

/** Phrase -> gloss -> real clips, with honest fingerspelling fallback. Never fabricates a sign. */
export async function planSigns(phrase: string, source: SignSource = defaultSignSource(), signLanguage: SignLanguageCode = DEFAULT_SIGN_LANGUAGE, opts?: ResolveOptions): Promise<SignPlan> {
  // A single typed letter ("A", "i") means that fingerspelled letter, not the article "a" (dropped) or the word "I" (ME).
  if (signLanguage === DEFAULT_SIGN_LANGUAGE && /^[A-Za-z][.!?]?$/.test(phrase.trim())) return planFingerspell(phrase.trim()[0], source, signLanguage, opts)
  const gloss = toGloss(phrase)
  const items: PlaybackItem[] = []
  const missing: string[] = []
  const refused: SignPlan['refused'] = []
  const playable = async (g: string) => {
    const raw = await source.resolve(g, signLanguage, opts)
    const c = raw && clipSignLanguage(raw) === signLanguage ? raw : null
    if (c && !isPlayable(c)) refused.push({ gloss: normalizeGloss(g), reason: refusalReason(c)! })
    return isPlayable(c) ? c : null
  }
  for (const token of gloss.tokens) {
    const clip = token.fingerspell ? null : await playable(token.gloss)
    if (clip) { items.push({ type: 'clip', token, clip }); continue }
    if (signLanguage !== DEFAULT_SIGN_LANGUAGE && !token.fingerspell) {
      // Fingerspelling the ENGLISH word in LSM/CSL would be wrong, and ASL is never a stand-in.
      missing.push(token.gloss); items.push({ type: 'missing', token, signLanguage }); continue
    }
    const word = token.fingerspell ? token.english : token.gloss
    const letters = await Promise.all(fingerspellLetters(word).map(async (letter) => ({ letter, clip: await playable(`FS-${letter}`) })))
    if (!token.fingerspell) missing.push(token.gloss)
    letters.filter((l) => !l.clip).forEach((l) => missing.push(`FS-${l.letter}`))
    items.push({ type: 'fingerspell', token, letters, clipNeeded: true })
  }
  return { gloss, items, missing: [...new Set(missing)], refused }
}

/** Fingerspell a word letter by letter (used by tracing). Missing letter clips are reported, never faked. */
export async function planFingerspell(word: string, source: SignSource = defaultSignSource(), signLanguage: SignLanguageCode = DEFAULT_SIGN_LANGUAGE, opts?: ResolveOptions): Promise<SignPlan> {
  const refused: SignPlan['refused'] = []
  const letters = await Promise.all(fingerspellLetters(word).map(async (letter) => {
    const raw = await source.resolve(`FS-${letter}`, signLanguage, opts)
    const c = raw && clipSignLanguage(raw) === signLanguage ? raw : null
    if (c && !isPlayable(c)) refused.push({ gloss: `FS-${letter}`, reason: refusalReason(c)! })
    return { letter, clip: isPlayable(c) ? c : null }
  }))
  const token: GlossToken = { gloss: word.toUpperCase(), fingerspell: true, english: word }
  const allClips = letters.every((l) => l.clip)
  return {
    gloss: { tokens: [token], question: null },
    items: allClips && letters.length === 1 && letters[0].clip!.kind !== 'diagram'
      ? [{ type: 'clip', token, clip: letters[0].clip! }]
      : [{ type: 'fingerspell', token, letters, clipNeeded: true }],
    missing: letters.filter((l) => !l.clip).map((l) => `FS-${l.letter}`),
    refused,
  }
}
