import { getStore } from '../storage/store'

/**
 * Per-card extras a grown-up attaches, keyed by the card's picture key (photoKey):
 * - cardlock:<key>   the picture (and the sign clip on that card) is locked
 * - cardanim:<key>   an optional celebration animation (GIF, WebP, muted MP4/WebM), max ~3 MB
 * Both live under the family scope, so they sync to the family's private storage.
 */
const LOCK = 'cardlock:'
const ANIM = 'cardanim:'
export const ANIM_MAX_BYTES = 3_000_000
export const ANIM_TYPES = ['image/gif', 'image/webp', 'video/mp4', 'video/webm']

const listeners = new Set<() => void>()
let version = 0
export const mediaVersion = () => version
export function onCardMediaChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
const bump = () => { version++; listeners.forEach((f) => f()) }
export const bumpCardMedia = bump

export const isCardLocked = async (key: string) => (await getStore().get<boolean>(LOCK + key)) === true
export async function setCardLocked(key: string, locked: boolean) {
  if (locked) await getStore().set(LOCK + key, true)
  else await getStore().del(LOCK + key)
  bump()
}

export interface CardAnimation { blob: Blob; type: string }
export const getCardAnimation = (key: string) => getStore().get<CardAnimation>(ANIM + key)

export class AnimationError extends Error {}
export function checkAnimation(file: Blob): void {
  if (!ANIM_TYPES.includes(file.type)) throw new AnimationError('Please choose an animated GIF or WebP, or a short MP4 or WebM video.')
  if (file.size > ANIM_MAX_BYTES) throw new AnimationError('That animation is too big. Please use one under 3 MB.')
}
export async function saveCardAnimation(key: string, file: Blob) {
  checkAnimation(file)
  await getStore().set<CardAnimation>(ANIM + key, { blob: file, type: file.type })
  bump()
}
export async function removeCardAnimation(key: string) { await getStore().del(ANIM + key); bump() }

/** Optional custom text for the neon letter-by-letter flash (creator-editable). Empty = use the card's word. */
const NEON = 'cardneon:'
export const getNeonText = (key: string) => getStore().get<string>(NEON + key)
export async function setNeonText(key: string, text: string) {
  const clean = text.trim()
  if (clean) await getStore().set(NEON + key, clean)
  else await getStore().del(NEON + key)
  bump()
}
