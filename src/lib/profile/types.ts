/** Sex as recorded on the child's profile. Used only to pick restroom signage. */
export type ChildSex = 'boy' | 'girl' | 'unspecified'

export interface ChildProfile {
  id: string
  parentId: string
  name: string
  sex: ChildSex
  /** Optional photo, stored locally as a Blob. */
  photo?: Blob
  createdAt: number
}
