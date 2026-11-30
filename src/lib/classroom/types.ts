import type { PictogramId } from '../board/concepts'

export interface Classroom { id: string; name: string; joinCode: string }

/** A child linked to a classroom by their parent. Minimal by design: first name, optional photo and favorite picture. */
export interface RosterStudent {
  classroomId: string
  childId: string
  parentId: string
  displayName: string
  /** Supabase: storage path. Demo: not used (photo blob kept locally). */
  photoPath?: string | null
  photo?: Blob | null
  /** Optional "picture password": the child's favorite pictogram. Not a security control, just "is this you?". */
  picturePassword?: PictogramId | null
  parentConsent: boolean
}

export type Activity = 'tracing' | 'signs' | 'phrases'
export type Outcome = 'success' | 'needs-help'

export interface Demonstration {
  id: string
  classroomId: string
  childId: string
  activity: Activity
  items: string[]
  outcome: Outcome
  /** epoch ms */
  at: number
}
export type NewDemonstration = Omit<Demonstration, 'id' | 'at'> & { at?: number }

export interface Membership { classroomId: string; classroomName: string; childId: string; displayName: string; parentConsent: boolean; picturePassword?: PictogramId | null }

export interface JoinInput {
  code: string
  childId: string
  displayName: string
  photo?: Blob | null
  picturePassword?: PictogramId | null
  consent: boolean
}

export interface ChildProgress { lettersTraced: number; wordsTraced: number; words: string[]; demosThisWeek: number }
