import { useSyncExternalStore } from 'react'
import { registerSharedTranslation } from '../i18n/translations'
import type { SignClip } from '../sign/types'
import type { SignSource } from '../sign/signSource'
import type { SignLanguageCode } from '../i18n/languages'

/**
 * The shared cards library: finished cards the Bloom creator (Ricardo) publishes for EVERY family.
 * Supabase table public.shared_cards + storage bucket "bloom-shared". Only creators can write (enforced by RLS in the
 * database; the app only shows the controls to the creator). Every signed-in family reads PUBLISHED cards.
 * Published cards merge with the built-ins: Talk board (Food subgroup by category), flashcards (definition, photo,
 * celebration animation, Spanish name) and the daily words topic pool. A family's own custom words stay private and win
 * over a shared card with the same word for that family.
 * Sign clips: only a REAL recorded clip, with a signer name and license; it plays only once marked verified.
 */
export type SharedCategory = 'fruits' | 'vegetables' | 'home' | 'fast' | 'candy' | 'other'
export const SHARED_CATEGORIES: { id: SharedCategory; label: string }[] = [
  { id: 'fruits', label: 'Fruits' }, { id: 'vegetables', label: 'Vegetables' }, { id: 'home', label: 'Home food' },
  { id: 'fast', label: 'Fast food' }, { id: 'candy', label: 'Candy' }, { id: 'other', label: 'Other (not food)' },
]
export interface SharedCard {
  id: string
  /** Upper-case letters and single spaces (what the child traces). */
  word: string
  es?: string
  definition: string
  category: SharedCategory
  photoPath?: string
  animationPath?: string
  animationType?: string
  signClipPath?: string
  signSigner?: string
  signLicense?: string
  signVerified: boolean
  published: boolean
  updatedAt: string
}
export interface SharedCardInput {
  id?: string
  word: string
  es?: string
  definition: string
  category: SharedCategory
  published: boolean
  signSigner?: string
  signLicense?: string
  signVerified?: boolean
}
export interface SharedCardFiles { photo?: Blob | null; animation?: Blob | null; signClip?: Blob | null }

export interface SharedCardsBackend {
  /** Published cards (a creator also gets drafts). Signed out: nothing. */
  list(): Promise<SharedCard[]>
  save(input: SharedCardInput, files?: SharedCardFiles): Promise<SharedCard>
  setPublished(id: string, published: boolean): Promise<void>
  remove(id: string): Promise<void>
  media(path: string): Promise<Blob | null>
}

/** The shared_cards.word column allows up to 24 letters (a database check). */
export const MAX_SHARED_WORD = 24
export const cleanSharedWord = (s: string) => s.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_SHARED_WORD)
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')

/** Why a card cannot be saved/published yet (null = fine). A definition is required before Publish. */
export function sharedCardProblem(input: SharedCardInput, files: SharedCardFiles = {}, existing?: SharedCard): string | null {
  if (!cleanSharedWord(input.word)) return 'Type the word (letters only).'
  if (input.published && !input.definition.trim()) return 'Add a short definition before publishing.'
  if (input.definition.trim().length > 400) return 'Keep the definition under 400 letters.'
  const hasClip = !!files.signClip || !!existing?.signClipPath
  if (hasClip && (!input.signSigner?.trim() || !input.signLicense?.trim())) return 'A sign clip needs the signer’s name and their release/license (real signer clips only).'
  return null
}

// ───────── registry (what the app shows) ─────────
let backend: SharedCardsBackend | null = null
let cards: SharedCard[] = []
let version = 0
const listeners = new Set<() => void>()
const emit = () => { version++; listeners.forEach((f) => f()) }
const media = new Map<string, Promise<Blob | null>>()

export function setSharedCardsBackend(b: SharedCardsBackend | null) { backend = b; media.clear() }
export function getSharedCardsBackend() { return backend }
export function setSharedCards(list: SharedCard[]) {
  cards = list
  for (const c of list) registerSharedTranslation(c.word, 'es', c.published ? c.es : undefined)
  emit()
}
export async function refreshSharedCards(): Promise<SharedCard[]> {
  if (!backend) { setSharedCards([]); return [] }
  try { setSharedCards(await backend.list()) } catch { /* offline / signed out: keep what we had */ }
  return cards
}
export function clearSharedCards() { for (const c of cards) registerSharedTranslation(c.word, 'es', undefined); media.clear(); setSharedCards([]) }

/** Every card the registry holds (a creator sees drafts here too). */
export const allSharedCards = () => cards
/** Only published cards: what families see. */
export const publishedSharedCards = () => cards.filter((c) => c.published)
export const sharedCardFor = (text: string): SharedCard | undefined => { const k = norm(text); return k ? publishedSharedCards().find((c) => norm(c.word) === k) : undefined }
export const sharedDefinition = (text: string): string | undefined => sharedCardFor(text)?.definition?.trim() || undefined
export const sharedWords = () => publishedSharedCards().map((c) => c.word)

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const sharedVersion = () => version
export const onSharedChange = subscribe
export function useSharedCards(): SharedCard[] { useSyncExternalStore(subscribe, sharedVersion, sharedVersion); return cards }

export type SharedMediaKind = 'photo' | 'animation' | 'sign'
/** A shared card's media file (downloaded once per session). */
export function sharedMedia(card: SharedCard, kind: SharedMediaKind): Promise<Blob | null> {
  const path = kind === 'photo' ? card.photoPath : kind === 'animation' ? card.animationPath : card.signClipPath
  if (!path || !backend) return Promise.resolve(null)
  const key = `${path}@${card.updatedAt}`
  if (!media.has(key)) media.set(key, backend.media(path).catch(() => null))
  return media.get(key)!
}
export const sharedMediaFor = (text: string, kind: SharedMediaKind) => { const c = sharedCardFor(text); return c ? sharedMedia(c, kind) : Promise.resolve(null) }

/**
 * The published shared card a phrase is about: the card with the same word, or else the shared card whose word appears in the
 * phrase ("I want grapes" -> GRAPES, "I want dragon fruit" -> DRAGON FRUIT; the longest match wins). Lets a spoken or typed
 * sentence show the fruit/produce picture on the main picture, the same card used for practice.
 */
export function sharedCardInText(text: string): SharedCard | undefined {
  const exact = sharedCardFor(text)
  if (exact) return exact
  const hay = ` ${text.toUpperCase().replace(/[^A-Z]+/g, ' ').trim()} `
  let best: SharedCard | undefined
  for (const c of publishedSharedCards()) {
    const w = c.word.toUpperCase().replace(/[^A-Z]+/g, ' ').trim()
    if (w && hay.includes(` ${w} `) && (!best || w.length > best.word.toUpperCase().replace(/[^A-Z]+/g, ' ').trim().length)) best = c
  }
  return best
}
export const sharedMediaInText = (text: string, kind: SharedMediaKind) => { const c = sharedCardInText(text); return c ? sharedMedia(c, kind) : Promise.resolve(null) }

// ───────── in-memory backend (demo without Supabase, and tests) ─────────
/** Mirrors the database rules: only `isCreator()` may write; others read published cards only. */
export class LocalSharedCards implements SharedCardsBackend {
  rows: SharedCard[] = []
  files = new Map<string, Blob>()
  private isCreator: () => boolean
  private signedIn: () => boolean
  constructor(isCreator: () => boolean, signedIn: () => boolean = () => true) { this.isCreator = isCreator; this.signedIn = signedIn }
  private need() { if (!this.isCreator()) throw Object.assign(new Error('Only the Bloom creator can change shared cards.'), { code: '42501' }) }
  async list() { if (!this.signedIn()) return []; return this.rows.filter((r) => r.published || this.isCreator()).map((r) => ({ ...r })) }
  async save(input: SharedCardInput, files: SharedCardFiles = {}) {
    this.need()
    const word = cleanSharedWord(input.word)
    const prev = this.rows.find((r) => (input.id ? r.id === input.id : r.word === word))
    const problem = sharedCardProblem(input, files, prev)
    if (problem) throw new Error(problem)
    const id = prev?.id ?? `sc_${Math.random().toString(36).slice(2, 10)}`
    const put = (kind: string, b?: Blob | null) => { if (!b) return undefined; const p = `cards/${id}/${kind}-${Date.now()}`; this.files.set(p, b); return p }
    const row: SharedCard = {
      id, word, es: input.es?.trim() || undefined, definition: input.definition.trim(), category: input.category,
      photoPath: put('photo', files.photo) ?? prev?.photoPath, animationPath: put('animation', files.animation) ?? prev?.animationPath,
      animationType: files.animation?.type || prev?.animationType, signClipPath: put('sign', files.signClip) ?? prev?.signClipPath,
      signSigner: input.signSigner?.trim() || undefined, signLicense: input.signLicense?.trim() || undefined, signVerified: !!input.signVerified,
      published: input.published, updatedAt: new Date().toISOString(),
    }
    this.rows = [...this.rows.filter((r) => r.id !== id), row]
    return { ...row }
  }
  async setPublished(id: string, published: boolean) {
    this.need()
    const r = this.rows.find((x) => x.id === id)
    if (!r) return
    if (published && !r.definition.trim()) throw new Error('Add a short definition before publishing.')
    r.published = published; r.updatedAt = new Date().toISOString()
  }
  async remove(id: string) { this.need(); this.rows = this.rows.filter((r) => r.id !== id) }
  async media(path: string) { return this.files.get(path) ?? null }
}

// ───────── sign clips from the shared library (real recordings only) ─────────
const clipUrls = new Map<string, string>()
/** ASL word clips attached to published shared cards. Never generated: the creator uploads a real signer's recording,
 *  with the signer's name and release; the player still refuses it until it is marked verified. */
export const sharedSignSource: SignSource = {
  id: 'shared-library',
  async resolve(gloss: string, signLanguage: SignLanguageCode = 'ASL'): Promise<SignClip | null> {
    if (signLanguage !== 'ASL') return null
    const g = gloss.replace(/^[A-Za-z]+:/, '')
    const card = publishedSharedCards().find((c) => c.signClipPath && norm(c.word) === norm(g))
    if (!card) return null
    const blob = await sharedMedia(card, 'sign')
    if (!blob) return null
    const k = `${card.signClipPath}@${card.updatedAt}`
    if (!clipUrls.has(k)) clipUrls.set(k, typeof URL !== 'undefined' && 'createObjectURL' in URL ? URL.createObjectURL(blob) : 'blob:shared')
    return {
      gloss: card.word.replace(/ /g, '-'), signLanguage: 'ASL', videoUrl: clipUrls.get(k)!, signer: card.signSigner ?? '',
      license: card.signLicense ?? '', source: 'Bloom shared library', verified: card.signVerified, kind: 'word',
    }
  },
  async list() { return [] },
}
