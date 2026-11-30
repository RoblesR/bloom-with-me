/** Sex as recorded on the child's profile. Used only to pick restroom signage. */
export type ChildSex = 'boy' | 'girl' | 'unspecified'

import type { LangCode } from '../i18n/languages'

export interface ChildProfile {
  id: string
  parentId: string
  name: string
  sex: ChildSex
  /** Optional photo, stored locally as a Blob. */
  photo?: Blob
  createdAt: number
  /** The family's home languages (1 or 2, primary first): the suggested spoken-language pair. Synced with the profile. */
  homeLanguages?: LangCode[]
}
