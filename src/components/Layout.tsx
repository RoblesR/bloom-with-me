import { NavLink, Link } from 'react-router-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Sideboard } from './Sideboard'
import { PhraseHandlerContext, TopBarSlot, type PhraseHandler } from './TopBar'
import { useDeliberateTaps } from '../lib/ui/useDeliberateTaps'
import { addPhrase } from '../lib/phrases/phrases'
import { LanguagePicker } from './LanguagePicker'
import { detectLanguage, getLanguages, setActiveLanguage } from '../lib/i18n/langPrefs'
import { sayPhrase } from '../lib/i18n/say'

export interface NavItem { to: string; label: string }

/**
 * Fixed top bar holding every action: nav, account/sync, the parent keyboard and the current
 * page's tools. Page content (including the writing areas) starts below it plus a dead-zone gap.
 */
export function Layout({ nav, children, right, kiosk = false }: { nav: NavItem[]; children: ReactNode; right?: ReactNode; kiosk?: boolean }) {
  const bar = useRef<HTMLElement>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const handler = useRef<PhraseHandler | null>(null)
  useDeliberateTaps(bar)

  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const apply = () => document.documentElement.style.setProperty('--bar-h', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const registry = useRef({ set: (h: PhraseHandler | null) => { handler.current = h } }).current
  const onTyped = useCallback(async (text: string) => {
    // Typing in a language makes it the active one (e.g. a parent types in Spanish).
    const typedIn = detectLanguage(text, getLanguages())
    setActiveLanguage(typedIn)
    if (handler.current) return handler.current(text)
    await addPhrase(text)
    sayPhrase(text, 'both', typedIn)
  }, [])
  useEffect(() => () => { handler.current = null }, [])

  return (
    <PhraseHandlerContext.Provider value={registry}>
      <TopBarSlot.Provider value={slot}>
        <a href="#main" className="sr-only">Skip to content</a>
        <header className={`topbar ${kiosk ? 'kiosk' : ''}`} ref={bar}>
          <div className="topbar-row">
            <Link to={kiosk ? '#' : '/'} className="brand" aria-label="Bloom With Me home" onClick={kiosk ? (e) => e.preventDefault() : undefined}>
              <img src="/favicon.svg" alt="" />
              <span>Bloom With Me</span>
            </Link>
            {!kiosk && (
              <nav className="app-nav" aria-label="Main">
                {nav.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label}</NavLink>
                ))}
              </nav>
            )}
            {!kiosk && right}
          </div>
          <div className="topbar-row topbar-tools-row">
            <div className="topbar-tools" ref={setSlot} role="toolbar" aria-label="Page tools" />
            <LanguagePicker />
            {!kiosk && <Sideboard onSubmit={onTyped} />}
          </div>
        </header>
        <main id="main" className={kiosk ? 'kiosk' : undefined}>{children}</main>
      </TopBarSlot.Provider>
    </PhraseHandlerContext.Provider>
  )
}
