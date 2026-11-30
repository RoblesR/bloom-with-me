import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Pages put their action buttons into the fixed top bar with <TopBarTools>. */
export const TopBarSlot = createContext<HTMLElement | null>(null)

export function TopBarTools({ children }: { children: ReactNode }) {
  const slot = useContext(TopBarSlot)
  return slot ? createPortal(children, slot) : null
}

/** Board registers its handler so a typed phrase plays on all three channels. Elsewhere it's saved and spoken. */
export type PhraseHandler = (text: string) => void | Promise<void>
export const PhraseHandlerContext = createContext<{ set: (h: PhraseHandler | null) => void }>({ set: () => {} })
export const usePhraseHandlerRegistry = () => useContext(PhraseHandlerContext)
