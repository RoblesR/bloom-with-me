import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { applyHomeDefault, setLanguages, suggestedPair, swapLanguages, toggleLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { LANGUAGES, LANG_CODES, SIGN_LANGUAGE_FOLLOWS_SPOKEN, type LangCode } from '../lib/i18n/languages'
import { UI_LANGS, setUiLang, useT, useUiLang } from '../lib/i18n/ui'
import { AslNotice } from './AslNotice'
import { pickVoiceFor, speechAvailable, useVoices } from '../lib/i18n/voice'

const pairLabel = (p: LangCode[]) => p.map((l) => LANGUAGES[l].nativeName).join(' + ')

/**
 * One-tap spoken-language picker in the fixed top bar. Unused chips are hidden on a phone, so
 * tapping English or ⋯ opens a menu (ported to the document, not clipped by the bar) with every
 * language. English stays the default; tapping Español adds it as the second language.
 */
export function LanguagePicker() {
  const { langs, active } = useLanguages()
  const { child } = useCurrentChild()
  const voices = useVoices()
  const [open, setOpen] = useState(false)
  const [uiOpen, setUiOpen] = useState(false)
  const uiBtn = useRef<HTMLButtonElement>(null)
  const { lang: uiLang } = useUiLang()
  const t = useT()
  const root = useRef<HTMLDivElement>(null)
  const home = child?.homeLanguages
  const homeKey = (home ?? []).join(',')
  useEffect(() => { applyHomeDefault(home) }, [homeKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const suggested = suggestedPair(home)

  const noVoice = (l: LangCode) => speechAvailable() && voices.length > 0 && !pickVoiceFor(l, voices)
  const pick = (l: LangCode) => {
    const turningOn = !langs.includes(l)
    setLanguages(toggleLanguage(langs, l), turningOn ? l : undefined)
  }
  const choose = (l: LangCode) => { pick(l); setOpen(false) }

  return (
    <div className="lang-picker" role="group" aria-label="Spoken languages" ref={root}>
      <button type="button" ref={uiBtn} className="lang-chip ui-lang-btn" aria-haspopup="dialog" aria-expanded={uiOpen} aria-controls="ui-lang-panel"
        aria-label={`${t('App language')}: ${UI_LANGS.find((l) => l.code === uiLang)?.name}`}
        onClick={() => { setOpen(false); setUiOpen((o) => !o) }}>
        <span aria-hidden="true">🌐</span> {UI_LANGS.find((l) => l.code === uiLang)?.nativeName}
      </button>
      {uiOpen && (
        <LangMenu id="ui-lang-panel" label={t('App language')} anchor={uiBtn.current} onClose={() => setUiOpen(false)}>
          <div className="ui-lang-list" role="radiogroup" aria-label={t('App language')}>
            {UI_LANGS.map((l) => (
              <button key={l.code} type="button" role="radio" aria-checked={uiLang === l.code} lang={l.code}
                className={`btn small ui-lang-option ${uiLang === l.code ? '' : 'secondary'}`}
                onClick={() => { setUiLang(l.code); setUiOpen(false) }}>
                {l.nativeName}
              </button>
            ))}
          </div>
          <AslNotice />
          <p className="muted small-print" style={{ margin: 0 }}>{t('Translations are drafts. A native speaker should review them.')}</p>
        </LangMenu>
      )}
      <span className="lang-picker-label" aria-hidden="true">🗣</span>
      {LANG_CODES.map((l) => {
        const on = langs.includes(l)
        const order = langs.indexOf(l)
        return (
          <button key={l} type="button" className={`lang-chip ${on ? 'on' : ''} ${on && l === active ? 'active' : ''}`} aria-pressed={on} lang={l}
            aria-label={`${LANGUAGES[l].name}${on ? (langs.length > 1 ? `, on, spoken ${order === 0 ? 'first' : 'second'}` : ', on') : ', off'}${noVoice(l) ? '. No voice for this language on this device' : ''}`}
            onClick={() => { if (on) setOpen(true); else pick(l) }}>
            {LANGUAGES[l].short}
            {on && langs.length > 1 && <sup aria-hidden="true">{order + 1}</sup>}
            {noVoice(l) && <span className="lang-warn" aria-hidden="true">no voice</span>}
          </button>
        )
      })}
      {langs.length === 2 && (
        <button type="button" className="lang-chip" onClick={() => setLanguages(swapLanguages(langs))}
          aria-label={`Swap order: ${pairLabel(swapLanguages(langs))}`} title="Swap which language goes first">⇄</button>
      )}
      <button type="button" className="lang-chip" aria-expanded={open} aria-controls="lang-more" aria-haspopup="dialog"
        onClick={() => { setUiOpen(false); setOpen((o) => !o) }} aria-label="More language options">{open ? '✕' : '⋯'}</button>
      {open && (
        <LangMenu anchor={root.current} onClose={() => setOpen(false)}>
          {LANG_CODES.map((l) => {
            const on = langs.includes(l)
            const order = langs.indexOf(l)
            return (
              <button key={l} type="button" lang={l}
                className={`btn small ${on ? '' : 'secondary'}`}
                aria-pressed={on}
                onClick={() => choose(l)}>
                {LANGUAGES[l].nativeName}{on ? (langs.length > 1 ? ` (${order === 0 ? 'first' : 'second'})` : ' (on)') : ''}
                {noVoice(l) ? ' · no voice' : ''}
              </button>
            )
          })}
          {suggested && (
            <button type="button" className={`btn small ${suggested.join() === langs.join() ? '' : 'secondary'}`}
              onClick={() => { setLanguages(suggested, suggested[0]); setOpen(false) }}>
              Home languages{child ? ` (${child.name})` : ''}: {pairLabel(suggested)}
            </button>
          )}
          {LANG_CODES.map((l) => (
            <button key={`only-${l}`} type="button" lang={l} className={`btn small secondary`}
              onClick={() => { setLanguages([l], l); setOpen(false) }}>Only {LANGUAGES[l].nativeName}</button>
          ))}
          <p className="muted small-print" style={{ margin: 0, flexBasis: '100%' }}>
            {SIGN_LANGUAGE_FOLLOWS_SPOKEN
              ? `Signs follow the language: ${langs.map((l) => `${LANGUAGES[l].nativeName} = ${LANGUAGES[l].signLanguage}`).join(' · ')}.`
              : 'Signs are in ASL for now, even when two spoken languages are on.'}
            {!speechAvailable() && ' This browser can\'t speak out loud.'}
            {langs.filter(noVoice).map((l) => ` No ${LANGUAGES[l].name} voice on this device: add one in the device's text-to-speech settings.`).join('')}
          </p>
        </LangMenu>
      )}
    </div>
  )
}

/** Fixed, portaled panel so the top bar's overflow cannot clip it on a phone or iPad. */
function LangMenu({ anchor, onClose, children, id = 'lang-more', label = 'Language options' }: { anchor: HTMLElement | null; onClose: () => void; children: ReactNode; id?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<CSSProperties>({ position: 'fixed', top: 8, right: 8, zIndex: 200 })
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current
      if (!el) return
      const pad = 8
      const r = anchor?.getBoundingClientRect()
      const w = el.offsetWidth || Math.min(360, window.innerWidth - pad * 2)
      const h = el.offsetHeight || 200
      let top = r ? r.bottom + pad : pad
      if (top + h > window.innerHeight - pad) top = Math.max(pad, (r?.top ?? pad) - pad - h)
      let left = r ? r.right - w : pad
      if (left < pad) left = pad
      if (left + w > window.innerWidth - pad) left = Math.max(pad, window.innerWidth - pad - w)
      setPos({ position: 'fixed', top, left, zIndex: 200, width: w })
    }
    place()
    const id = requestAnimationFrame(place)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [anchor])
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (ref.current?.contains(t) || anchor?.contains(t)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [anchor, onClose])
  if (typeof document === 'undefined') return null
  return createPortal(
    <div ref={ref} id={id} className="lang-more-panel" role="region" aria-label={label} style={pos}>
      {children}
    </div>,
    document.body,
  )
}
