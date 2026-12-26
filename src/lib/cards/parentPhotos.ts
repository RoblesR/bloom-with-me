import { getStore } from '../storage/store'
import { bumpCardMedia } from '../board/cardMedia'
import { builtinPhotoBlob, builtinPhotoUrl } from './builtinPhotos'

/**
 * Each student's own Mom and Dad photos (Dec 21, 2026), per Ricardo. A grown-up adds a photo of the child's real mom or dad,
 * either on the student's profile ("Who's here?" -> Add or edit children) or with the card's own grown-up picture buttons
 * ("Take a photo" / "Choose a picture") on the MOM or DAD card. The photo is saved for that one student only, keyed by the
 * student's id, and syncs privately within the family account so a parent can add it from their phone for that child's tablet. A student with no photo of their own sees the default 3D cartoon
 * MOM / DAD card. With no student picked, MOM and DAD always show the default cartoon, so one child's parents never show to
 * another child or to a signed-out visitor.
 */
export type ParentRole = 'mom' | 'dad'

const PREFIX = 'parentphoto:'
export const parentPhotoKey = (childId: string, role: ParentRole) => PREFIX + childId + ':' + role

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '')

const MOM_WORDS = new Set(['MOM', 'MOMMY', 'MOMMIE', 'MAMA', 'MUMMY', 'MUM', 'MOTHER', 'MOMS'])
const DAD_WORDS = new Set(['DAD', 'DADDY', 'DADA', 'PAPA', 'FATHER', 'DADS'])

/** 'mom' or 'dad' when the card or phrase is exactly a mom word or a dad word (MOM, Mommy, mamá, DAD, Daddy, papá...). */
export function parentRoleForWord(text: string): ParentRole | null {
  const key = norm(text)
  if (MOM_WORDS.has(key)) return 'mom'
  if (DAD_WORDS.has(key)) return 'dad'
  return null
}

/**
 * The parent a Talk board phrase is about when it is exactly a mom/dad word, or a short phrase that names one of them
 * ("my mom", "I love dad"). Longer sentences keep their usual picture.
 */
export function parentRoleInText(text: string): ParentRole | null {
  const exact = parentRoleForWord(text)
  if (exact) return exact
  const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(Boolean)
  if (words.length > 3) return null
  const mom = words.some((w) => MOM_WORDS.has(w))
  const dad = words.some((w) => DAD_WORDS.has(w))
  if (mom && !dad) return 'mom'
  if (dad && !mom) return 'dad'
  return null
}

export const defaultParentCardUrl = (role: ParentRole) => (role === 'mom' ? '/cards/mom-card.webp' : '/cards/dad-card.webp')

export async function getParentPhoto(childId: string, role: ParentRole): Promise<Blob | undefined> {
  return getStore().get<Blob>(parentPhotoKey(childId, role))
}

export async function saveParentPhoto(childId: string, role: ParentRole, blob: Blob): Promise<void> {
  if (!childId) throw new Error('Pick a student first.')
  await getStore().set(parentPhotoKey(childId, role), blob)
  bumpCardMedia()
}

/** Back to the default 3D cartoon card for this student. Other students' photos are not touched. */
export async function resetParentPhoto(childId: string, role: ParentRole): Promise<void> {
  await getStore().del(parentPhotoKey(childId, role))
  bumpCardMedia()
}

/** Remove both parent photos of a student who is being removed. */
export async function removeParentPhotos(childId: string): Promise<void> {
  await getStore().del(parentPhotoKey(childId, 'mom'))
  await getStore().del(parentPhotoKey(childId, 'dad'))
  bumpCardMedia()
}

export interface ParentPicture {
  blob: Blob
  /** 'custom' = this student's own parent photo; 'default' = the 3D cartoon MOM / DAD card. */
  source: 'custom' | 'default'
  role: ParentRole
}

/**
 * The picture for a MOM or DAD card for the active student: that student's own parent photo if they have one, otherwise the
 * default 3D cartoon card. Returns null when the text is not a mom or dad word.
 */
export async function parentPictureFor(text: string, childId: string | null | undefined): Promise<ParentPicture | null> {
  const role = parentRoleInText(text)
  if (!role) return null
  if (childId) {
    const own = await getParentPhoto(childId, role)
    if (own) return { blob: own, source: 'custom', role }
  }
  const url = builtinPhotoUrl(role.toUpperCase()) ?? defaultParentCardUrl(role)
  const blob = await builtinPhotoBlob(url)
  return blob ? { blob, source: 'default', role } : null
}
