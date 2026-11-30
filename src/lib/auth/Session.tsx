import { createContext, useContext } from 'react'
import type { ParentAccount } from './auth'

export interface SessionValue { parent: ParentAccount | null; setParent: (p: ParentAccount | null) => void }
export const SessionContext = createContext<SessionValue>({ parent: null, setParent: () => {} })
export const useSession = () => useContext(SessionContext)
