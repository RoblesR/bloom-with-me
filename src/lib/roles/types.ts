import type { ConfusionEvent } from '../confusion/confusion'

/** Staff roles. BII and teachers and other staff all review student work; the label is for display. */
export type StaffRole = 'bii' | 'teacher' | 'staff'
export const STAFF_ROLE_LABEL: Record<StaffRole, string> = { bii: 'Behavioral interventionist (BII)', teacher: 'Teacher', staff: 'Staff' }

export interface StaffMember {
  userId: string
  email?: string | null
  displayName: string
  role: StaffRole
  /** Sees every class. Otherwise: assigned classes plus classes they teach. */
  allClasses: boolean
  classroomIds: string[]
}

export interface MyRoles {
  staff: StaffMember | null
  isAdmin: boolean
  /** How many children this account is linked to as a parent or guardian (read-only view). */
  linkedChildren: number
}

/** One child's work lives in the family rows of the account that holds the child's profile (ownerId). */
export interface StudentRef {
  ownerId: string
  childId: string
  displayName: string
  classroomId?: string
  classroomName?: string
}

export interface ParentLink extends StudentRef { linkedAt: number }

export interface Invite {
  code: string
  ownerId: string
  childId: string
  displayName: string
  expiresAt: number
  redeemedAt: number | null
}

export type ReviewStatus = 'on-track' | 'needs-practice' | 'great-week'
export const REVIEW_LABEL: Record<ReviewStatus, string> = { 'on-track': 'On track', 'needs-practice': 'Needs practice', 'great-week': 'Great week' }
export interface Review { id: string; status: ReviewStatus; reviewerName: string; at: number }

export interface HomeworkWeek { week: number; done: number; total: number | null; words: string[] }

export interface StudentWork {
  tracing: { letters: number; words: number; distinctWords: string[]; lastAt: number | null; recent: { kind: 'letter' | 'word'; value: string; at: number }[] }
  homework: HomeworkWeek[]
  confusion: { total: number; bySignal: Record<ConfusionEvent['signal'], number>; recent: ConfusionEvent[] }
  reviews: Review[]
  lastActive: number | null
}

/** A synced family row as the server returns it. */
export interface WorkRow { key: string; value: unknown }
