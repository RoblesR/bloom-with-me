import manifestJson from '../../../sign-library/manifest.json'
import { getStore } from '../storage/store'
import { fingerspellLetters, normalizeGloss, toGloss, type GlossResult, type GlossToken } from './gloss'
import type { SignClip, SignManifest } from './types'

/** Anything that can turn a gloss into a real recorded clip. */
export interface SignSource {
  readonly id: string
  resolve(gloss: string): Promise<SignClip | null>
  list(): Promise<SignClip[]>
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
      const k = normalizeGloss(c.gloss)
      this.byGloss.set(k, [...(this.byGloss.get(k) ?? []), c])
    }
  }
  async resolve(gloss: string) {
    const all = this.byGloss.get(normalizeGloss(gloss)) ?? []
    return all.find((c) => c.verified) ?? all[0] ?? null
  }
  async list() { return [...this.manifest.clips] }
}

/** Clips a parent/admin recorded and uploaded on this device (IndexedDB). */
export interface StoredClip extends Omit<SignClip, 'videoUrl'> { blob: Blob; uploadedAt: number }
const CLIP_PREFIX = 'clip:'

export async function saveLocalClip(clip: Omit<StoredClip, 'uploadedAt'>) {
  const gloss = normalizeGloss(clip.gloss)
  await getStore().set<StoredClip>(CLIP_PREFIX + gloss, { ...clip, gloss, uploadedAt: Date.now() })
}
export async function deleteLocalClip(gloss: string) { await getStore().del(CLIP_PREFIX + normalizeGloss(gloss)) }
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
  async resolve(gloss: string) {
    const c = await getStore().get<StoredClip>(CLIP_PREFIX + normalizeGloss(gloss))
    if (!c) return null
    const url = this.urls.get(c.gloss) ?? toObjectUrl(c.blob)
    this.urls.set(c.gloss, url)
    const { blob: _blob, uploadedAt: _u, ...rest } = c
    return { ...rest, videoUrl: url }
  }
  async list() {
    const clips = await listLocalClips()
    return Promise.all(clips.map(async (c) => (await this.resolve(c.gloss))!))
  }
}

/** Tries each source in order; prefers a verified clip from any source over an unverified one. */
export class CompositeSignSource implements SignSource {
  readonly id = 'composite'
  sources: SignSource[]
  constructor(sources: SignSource[]) { this.sources = sources }
  async resolve(gloss: string) {
    const found = (await Promise.all(this.sources.map((s) => s.resolve(gloss)))).filter(Boolean) as SignClip[]
    return found.find((c) => c.verified) ?? found[0] ?? null
  }
  async list() { return (await Promise.all(this.sources.map((s) => s.list()))).flat() }
}

/** Extra sources (e.g. featured signer clips) register here. */
const extraSources: SignSource[] = []
export function registerSignSource(source: SignSource) {
  if (!extraSources.some((s) => s.id === source.id)) extraSources.push(source)
}
export function defaultSignSource(): SignSource {
  return new CompositeSignSource([new LocalUploadSignSource(), ...extraSources, new ManifestSignSource()])
}

export type PlaybackItem =
  | { type: 'clip'; token: GlossToken; clip: SignClip }
  /** No clip for this gloss: fingerspell it, and say plainly that a clip is needed. */
  | { type: 'fingerspell'; token: GlossToken; letters: { letter: string; clip: SignClip | null }[]; clipNeeded: true }

export interface SignPlan { gloss: GlossResult; items: PlaybackItem[]; missing: string[] }

/** Phrase -> gloss -> real clips, with honest fingerspelling fallback. Never fabricates a sign. */
export async function planSigns(phrase: string, source: SignSource = defaultSignSource()): Promise<SignPlan> {
  const gloss = toGloss(phrase)
  const items: PlaybackItem[] = []
  const missing: string[] = []
  for (const token of gloss.tokens) {
    const clip = token.fingerspell ? null : await source.resolve(token.gloss)
    if (clip) { items.push({ type: 'clip', token, clip }); continue }
    const word = token.fingerspell ? token.english : token.gloss
    const letters = await Promise.all(fingerspellLetters(word).map(async (letter) => ({ letter, clip: await source.resolve(`FS-${letter}`) })))
    if (!token.fingerspell) missing.push(token.gloss)
    letters.filter((l) => !l.clip).forEach((l) => missing.push(`FS-${l.letter}`))
    items.push({ type: 'fingerspell', token, letters, clipNeeded: true })
  }
  return { gloss, items, missing: [...new Set(missing)] }
}

/** Fingerspell a word letter by letter (used by tracing). Missing letter clips are reported, never faked. */
export async function planFingerspell(word: string, source: SignSource = defaultSignSource()): Promise<SignPlan> {
  const letters = await Promise.all(fingerspellLetters(word).map(async (letter) => ({ letter, clip: await source.resolve(`FS-${letter}`) })))
  const token: GlossToken = { gloss: word.toUpperCase(), fingerspell: true, english: word }
  const allClips = letters.every((l) => l.clip)
  return {
    gloss: { tokens: [token], question: null },
    items: allClips && letters.length === 1
      ? [{ type: 'clip', token, clip: letters[0].clip! }]
      : [{ type: 'fingerspell', token, letters, clipNeeded: true }],
    missing: letters.filter((l) => !l.clip).map((l) => `FS-${l.letter}`),
  }
}
