import { NavLink, Link, useLocation } from 'react-router-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Sideboard } from './Sideboard'
import { PhraseHandlerContext, TopBarSlot, type PhraseHandler } from './TopBar'
import { useDeliberateTaps } from '../lib/ui/useDeliberateTaps'
import { addPhrase, findDuplicatePhrase } from '../lib/phrases/phrases'
import { CommunicatorOverlay, SavePhrasePrompt } from './Communicator'
import { LanguagePicker } from './LanguagePicker'
import { useT } from '../lib/i18n/ui'
import { detectLanguage, getLanguages, setActiveLanguage } from '../lib/i18n/langPrefs'
import { sayPhrase } from '../lib/i18n/say'

export interface NavItem { to: string; label: string; short?: string; icon?: string }

/** Icons and short labels for the compact (phone / short-landscape) bar. */
const NAV_META: Record<string, { short: string; icon: string }> = {
  '/': { short: 'Home', icon: '🏠' },
  '/board': { short: 'Talk', icon: '💬' },
  '/trace': { short: 'Trace', icon: '✍️' },
  '/homework': { short: 'Homework', icon: '📝' },
  '/signers': { short: 'Meet', icon: '👋' },
  '/profiles': { short: 'Children', icon: '👪' },
  '/review': { short: 'Review', icon: '📋' },
  '/settings': { short: 'Settings', icon: '⚙️' },
  '/classroom': { short: 'Class', icon: '🏫' },
  '/staff': { short: 'Staff', icon: '🧑‍🏫' },
  '/family': { short: 'My child', icon: '🌱' },
  '/signs': { short: 'Upload ASL clip', icon: '🖐️' },
  '/admin/signers': { short: 'Signers', icon: '⭐' },
  '/my-avatar': { short: 'Signer', icon: '🧒' },
  '/shared-cards': { short: 'Flashcards', icon: '🗂️' },
}
const PRIMARY = new Set(['/', '/board', '/trace', '/homework', '/signers'])
const meta = (n: NavItem) => ({ short: n.short ?? NAV_META[n.to]?.short ?? n.label, icon: n.icon ?? NAV_META[n.to]?.icon ?? '•' })

const SHORT_LANDSCAPE = '(max-height: 500px) and (orientation: landscape)'
/** After a reveal, ignore scroll-driven hiding for this long, and until this much deliberate downward scroll. */
export const REVEAL_HOLD_MS = 1500
export const REVEAL_HOLD_PX = 60

/**
 * Fixed top bar holding every action: nav, account/sync, the parent keyboard and the current
 * page's tools. Page content (including the writing areas) starts below it plus a dead-zone gap.
 */
export const SAVED_CARD_PLAYED = 'bloom:saved-card-played'

export function Layout({ nav, children, right, kiosk = false }: { nav: NavItem[]; children: ReactNode; right?: ReactNode; kiosk?: boolean }) {
  const t = useT()
  const bar = useRef<HTMLElement>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const handler = useRef<PhraseHandler | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [away, setAway] = useState(false)
  const location = useLocation()
  const morePanel = useRef<HTMLDivElement>(null)
  // Swipe cues for the portrait top bar: soft edge fades show when more buttons are off to the left/right.
  const updateFades = useCallback(() => {
    const inner = bar.current?.querySelector<HTMLElement>('.topbar-inner') ?? null
    if (!inner) return
    const portrait = typeof window !== 'undefined' && !!window.matchMedia?.('(orientation: portrait)').matches
    const max = inner.scrollWidth - inner.clientWidth
    inner.classList.toggle('can-scroll-left', portrait && max > 2 && inner.scrollLeft > 2)
    inner.classList.toggle('can-scroll-right', portrait && max > 2 && inner.scrollLeft < max - 2)
  }, [])
  useEffect(() => {
    const inner = bar.current?.querySelector<HTMLElement>('.topbar-inner') ?? null
    if (!inner) return
    updateFades()
    inner.addEventListener('scroll', updateFades, { passive: true })
    window.addEventListener('resize', updateFades)
    const mq = window.matchMedia?.('(orientation: portrait)')
    mq?.addEventListener?.('change', updateFades)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateFades) : null
    ro?.observe(inner)
    for (const c of Array.from(inner.children)) ro?.observe(c)
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      for (const c of Array.from(inner.children)) ro?.observe(c)
      updateFades()
    }) : null
    mo?.observe(inner, { childList: true, subtree: true, characterData: true })
    return () => {
      inner.removeEventListener('scroll', updateFades)
      window.removeEventListener('resize', updateFades)
      mq?.removeEventListener?.('change', updateFades)
      ro?.disconnect()
      mo?.disconnect()
    }
  }, [updateFades, moreOpen, location.pathname])
  // Portrait (phones and portrait tablets), per Ricardo (Dec 21, 2026): the bar is one slim row, and the page tools
  // (Word, Pick my words, Replay, ...) live in the More drop-down instead of being squeezed out of the row.
  useLayoutEffect(() => {
    const tools = slot
    if (!tools || typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(orientation: portrait)')
    const place = () => {
      const panel = morePanel.current
      const end = bar.current?.querySelector('.topbar-end') ?? null
      if (mq.matches && moreOpen && panel) {
        if (tools.parentElement !== panel) panel.insertBefore(tools, panel.firstChild)
      } else if (end && end.parentElement && tools.nextElementSibling !== end) {
        end.parentElement.insertBefore(tools, end)
      }
    }
    place()
    mq.addEventListener?.('change', place)
    return () => {
      mq.removeEventListener?.('change', place)
      const end = bar.current?.querySelector('.topbar-end') ?? null
      if (end && end.parentElement && tools.nextElementSibling !== end) end.parentElement.insertBefore(tools, end)
    }
  }, [slot, moreOpen])
  useDeliberateTaps(bar)

  const primary = nav.filter((n) => PRIMARY.has(n.to))
  const secondary = nav.filter((n) => !PRIMARY.has(n.to))
  // If a page isn't in the primary set (unknown item), keep it in the main nav so it isn't lost.
  const extraPrimary = nav.filter((n) => !PRIMARY.has(n.to) && !NAV_META[n.to])
  const mainNav = [...primary, ...extraPrimary]

  useEffect(() => { setMoreOpen(false); setAway(false) }, [location.pathname])

  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const apply = () => {
      const peek = el.classList.contains('is-away')
      const h = peek ? 0 : Math.ceil(el.getBoundingClientRect().height)
      document.documentElement.style.setProperty('--bar-h', `${h}px`)
    }
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [away, moreOpen])

  // After the user brings the bar back ("☰ Menu") or opens More, scroll-driven hiding is ignored for
  // REVEAL_HOLD_MS and until the page has been scrolled deliberately down by REVEAL_HOLD_PX from where it was
  // at that moment. Momentum/inertia scroll events right after the tap therefore can't hide the bar again.
  const hold = useRef<{ until: number; y: number } | null>(null)
  const lastY = useRef(0)
  const moreOpenRef = useRef(false)
  moreOpenRef.current = moreOpen
  const pinBar = useCallback(() => {
    const main = document.getElementById('main')
    const y = main?.scrollTop ?? 0
    hold.current = { until: Date.now() + REVEAL_HOLD_MS, y }
    lastY.current = y // reset last so the next scroll is measured from the reveal position
    setAway(false)
  }, [])

  useEffect(() => {
    const main = document.getElementById('main')
    if (!main || kiosk) return
    const onScroll = () => {
      const short = window.matchMedia?.(SHORT_LANDSCAPE)?.matches ?? false
      const y = main.scrollTop
      if (!short) { setAway(false); lastY.current = y; return }
      const h = hold.current
      // The More panel is open: never hide the bar (and never close the panel) from scrolling.
      if (moreOpenRef.current) { setAway(false); lastY.current = y; return }
      if (h && (Date.now() < h.until || y < h.y + REVEAL_HOLD_PX)) {
        // Still held after a reveal: follow the position, but don't hide.
        lastY.current = y
        return
      }
      if (h) hold.current = null
      if (y > lastY.current && y > 20) { setMoreOpen(false); setAway(true) }
      else if (y < lastY.current - 8) setAway(false)
      lastY.current = y
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    const mq = window.matchMedia?.(SHORT_LANDSCAPE)
    const onMq = () => { if (!mq?.matches) setAway(false) }
    mq?.addEventListener?.('change', onMq)
    return () => { main.removeEventListener('scroll', onScroll); mq?.removeEventListener?.('change', onMq) }
  }, [kiosk])

  const registry = useRef({ set: (h: PhraseHandler | null) => { handler.current = h } }).current
  const [live, setLive] = useState<{ text: string; nonce: number } | null>(null)
  // A page change (e.g. tapping "Add a recorded clip" inside the popup) closes the Speak popup.
  useEffect(() => { setLive(null) }, [location.pathname])
  const [askSave, setAskSave] = useState<string | null>(null)
  const onTyped = useCallback(async (text: string) => {
    const typedIn = detectLanguage(text, getLanguages())
    setActiveLanguage(typedIn)
    // Never auto-save. Speak, sign, and show a flashcard; ask before adding to the list.
    sayPhrase(text, 'both', typedIn)
    setLive({ text, nonce: Date.now() })
    setAskSave(null)
    // Only a brand-new phrase gets the "save?" prompt, and only once we know it isn't already on the board.
    // A phrase that is already saved is simply played as the existing card: no save and no replace prompt.
    findDuplicatePhrase(text).then((d) => { if (!d) setAskSave(text) }).catch(() => {})
    // Pages may listen (e.g. to highlight the board) but must not save.
    handler.current?.(text)
  }, [])
  useEffect(() => () => { handler.current = null }, [])
  const dismissAsk = useCallback(() => setAskSave(null), [])
  // Tapping a saved card on the Talk board never asks to save: clear any prompt left from an earlier typed phrase.
  useEffect(() => {
    const clear = () => setAskSave(null)
    window.addEventListener(SAVED_CARD_PLAYED, clear)
    return () => window.removeEventListener(SAVED_CARD_PLAYED, clear)
  }, [])

  const link = (n: NavItem) => {
    const m = meta(n)
    return (
      <NavLink key={n.to} to={n.to} end={n.to === '/'} aria-label={t(n.label)} className="nav-link">
        <span className="nav-icon" aria-hidden="true">{m.icon}</span>
        <span className="nav-label-full">{t(n.label)}</span>
        <span className="nav-label-short">{t(m.short)}</span>
      </NavLink>
    )
  }

  return (
    <PhraseHandlerContext.Provider value={registry}>
      <TopBarSlot.Provider value={slot}>
        <a href="#main" className="sr-only">{t('Skip to content')}</a>
        <header className={`topbar ${kiosk ? 'kiosk' : ''} ${away ? 'is-away' : ''}`} ref={bar}>
          <div className="topbar-inner">
            <Link to={kiosk ? '#' : '/'} className="brand" aria-label="Bloom With Me home" onClick={kiosk ? (e) => e.preventDefault() : undefined}>
              <img src="/favicon.svg" alt="" />
              <span className="brand-name">Bloom With Me</span>
            </Link>
            {!kiosk && (
              <nav className="app-nav" aria-label="Main">
                {mainNav.map(link)}
                {secondary.map((n) => {
                  const m = meta(n)
                  return (
                    <NavLink key={n.to} to={n.to} end={n.to === '/'} aria-label={t(n.label)} className="nav-link nav-desktop-only">
                      <span className="nav-icon" aria-hidden="true">{m.icon}</span>
                      <span className="nav-label-full">{t(n.label)}</span>
                      <span className="nav-label-short">{t(m.short)}</span>
                    </NavLink>
                  )
                })}
              </nav>
            )}
            {!kiosk && right && <div className="topbar-account">{right}</div>}
            <div className="topbar-break" aria-hidden="true" />
            <div className="topbar-tools" ref={setSlot} role="toolbar" aria-label="Page tools" />
            <div className="topbar-end">
              <LanguagePicker />
              {!kiosk && <Sideboard onSubmit={onTyped} onTyping={dismissAsk} />}
              {!kiosk && (
                <button type="button" className="topbar-more-btn" aria-expanded={moreOpen} aria-controls="topbar-more"
                  onClick={() => { pinBar(); setMoreOpen((o) => !o) }}>
                  {moreOpen ? '✕' : t('More')}
                </button>
              )}
            </div>
          </div>
          {moreOpen && !kiosk && (
            <div id="topbar-more" ref={morePanel} className="topbar-more-panel" role="region" aria-label="More">
              {secondary.length > 0 && (
                <nav className="topbar-more-nav" aria-label="More pages">
                  {secondary.map(link)}
                </nav>
              )}
              {right && <div className="topbar-more-account">{right}</div>}
            </div>
          )}
        </header>
        {away && !kiosk && (
          <button type="button" className="topbar-reveal" aria-label="Show menu" onClick={pinBar}>☰ {t('Menu')}</button>
        )}
        <main id="main" className={kiosk ? 'kiosk' : undefined}>{children}</main>
        {live && !kiosk && <CommunicatorOverlay text={live.text} nonce={live.nonce} onClose={() => setLive(null)} />}
        {askSave && !kiosk && (
          <SavePhrasePrompt text={askSave}
            onYes={async () => { await addPhrase(askSave); setAskSave(null) }}
            onNo={dismissAsk} />
        )}
      </TopBarSlot.Provider>
    </PhraseHandlerContext.Provider>
  )
}
