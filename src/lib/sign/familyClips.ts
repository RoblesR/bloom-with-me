import { getStore } from '../storage/store'
import { DEFAULT_SIGN_LANGUAGE, type SignLanguageCode } from '../i18n/languages'
import { normalizeGloss } from './gloss'
import { clipId, type SignSource } from './signSource'
import type { SignClip } from './types'

/**
 * A family's OWN sign-clip overrides. Stored under `familyclip:` which syncs to the family's private
 * storage (bloom-media family/<uid>/). The shared sign library (`clip:` keys, manifest) is never changed.
 * - blob: the family's own recording, played instead of the library clip
 * - hidden: the library clip is hidden for this family only (they can restore it)
 */
export interface FamilyClip { blob?: Blob; type?: string; hidden?: boolean; updatedAt: number }
export const FAMILY_CLIP_MAX_BYTES = 25_000_000
export const familyClipKey = (gloss: string, sl: SignLanguageCode = DEFAULT_SIGN_LANGUAGE) =>
  'familyclip:' + (sl === DEFAULT_SIGN_LANGUAGE ? normalizeGloss(gloss) : clipId(sl, gloss))

const listeners = new Set<() => void>()
let version = 0
export const familyClipVersion = () => version
export function onFamilyClipsChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
const bump = () => { version++; listeners.forEach((f) => f()) }

export const getFamilyClip = (gloss: string, sl?: SignLanguageCode) => getStore().get<FamilyClip>(familyClipKey(gloss, sl))

export class FamilyClipError extends Error {}
export async function saveFamilyClip(gloss: string, blob: Blob, sl?: SignLanguageCode) {
  if (!blob.type.startsWith('video/')) throw new FamilyClipError('Please choose or record a video.')
  if (blob.size > FAMILY_CLIP_MAX_BYTES) throw new FamilyClipError('That video is too big. Please use one under 25 MB.')
  await getStore().set<FamilyClip>(familyClipKey(gloss, sl), { blob, type: blob.type, hidden: false, updatedAt: Date.now() })
  bump()
}
/** Hide the sign for this family only. Their own recording (if any) is dropped; the shared library is untouched. */
export async function hideFamilyClip(gloss: string, sl?: SignLanguageCode) {
  await getStore().set<FamilyClip>(familyClipKey(gloss, sl), { hidden: true, updatedAt: Date.now() })
  bump()
}
/** Back to the shared library clip. */
export async function restoreFamilyClip(gloss: string, sl?: SignLanguageCode) {
  await getStore().del(familyClipKey(gloss, sl))
  bump()
}

/** A clip that stands for "hidden for this family". It is never played. */
export interface HiddenClip extends SignClip { hiddenByFamily: true }
export const isHiddenByFamily = (c: SignClip | null | undefined): boolean => !!c && (c as HiddenClip).hiddenByFamily === true

const urls = new Map<string, string>()
export class FamilySignSource implements SignSource {
  readonly id = 'family-overrides'
  async resolve(gloss: string, signLanguage: SignLanguageCode = DEFAULT_SIGN_LANGUAGE): Promise<SignClip | null> {
    const id = normalizeGloss(gloss)
    const rec = await getFamilyClip(id, signLanguage)
    if (!rec) return null
    const base = { gloss: id, signLanguage, signer: 'Your family', license: 'Family recording', source: 'Family recording', verified: true }
    if (rec.hidden || !rec.blob) return { ...base, videoUrl: '', hiddenByFamily: true } as HiddenClip
    const k = familyClipKey(id, signLanguage) + ':' + rec.updatedAt
    let url = urls.get(k)
    if (!url) { url = typeof URL !== 'undefined' && 'createObjectURL' in URL ? URL.createObjectURL(rec.blob) : 'blob:family'; urls.set(k, url) }
    return { ...base, videoUrl: url }
  }
  async list() { return [] }
}
