import { createContext, useContext } from 'react'
import type { ParentAccount } from './auth'

export interface SessionValue {
  parent: ParentAccount | null
  setParent: (p: ParentAccount | null) => void
  /** Bloom admin (Supabase: listed in the admins table). Demo mode: any signed-in parent. */
  isAdmin: boolean
  /** Staff (BII / teacher / staff) or admin: can open the staff dashboard. */
  isStaff?: boolean
  signOut: () => Promise<void>
}
export const SessionContext = createContext<SessionValue>({ parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} })
export const useSession = () => useContext(SessionContext)
