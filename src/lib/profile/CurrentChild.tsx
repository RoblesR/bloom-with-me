import { createContext, useContext } from 'react'
import type { ChildProfile } from './types'

export interface CurrentChildValue { child: ChildProfile | null; setChild: (c: ChildProfile | null) => void }
export const CurrentChildContext = createContext<CurrentChildValue>({ child: null, setChild: () => {} })
export const useCurrentChild = () => useContext(CurrentChildContext)
