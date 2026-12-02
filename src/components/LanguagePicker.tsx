import { useEffect, useState } from 'react'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { applyHomeDefault, setLanguages, suggestedPair, swapLanguages, toggleLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { LANGUAGES, LANG_CODES, SIGN_LANGUAGE_FOLLOWS_SPOKEN, type LangCode } from '../lib/i18n/languages'
import { pickVoiceFor, speechAvailable, useVoices } from '../lib/i18n/voice'

/** Show at most this many chips in the bar; the rest are under "More". */
const MAX_CHIPS = 4
const pairLabel = (p: LangCode[]) => p.map((l) => LANGUAGES[l].nativeName).join(' + ')

/**
 * One-tap spoken-language picker in the fixed top bar. Each chip turns a language on or off
 * (max two; the first is spoken first). Details open INSIDE the top bar (the bar grows and the
 * page moves down), so nothing ever floats over the tracing canvas.
 */
export function LanguagePicker() {
  const { langs, active } = useLanguages()
  const { child } = useCurrentChild()
  const voices = useVoices()
  const [open, setOpen] = useState(false)
  const home = child?.homeLanguages
  const homeKey = (home ?? []).join(',')
  useEffect(() => { applyHomeDefault(home) }, [homeKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const suggested = suggestedPair(home)

  const noVoice = (l: LangCode) => speechAvailable() && voices.length > 0 && !pickVoiceFor(l, voices)
  const chips = [...new Set<LangCode>([...langs, ...(suggested ?? []), ...LANG_CODES])].slice(0, Math.max(MAX_CHIPS, langs.length))
  const tap = (l: LangCode) => {
    const turningOn = !langs.includes(l)
    setLanguages(toggleLanguage(langs, l), turningOn ? l : undefined)
  }

  return (
    <div className="lang-picker" role="group" aria-label="Spoken languages">
      <span className="lang-picker-label" aria-hidden="true">🗣</span>
      {chips.map((l) => {
        const on = langs.includes(l)
        const order = langs.indexOf(l)
        return (
          <button key={l} type="button" className={`lang-chip ${on ? 'on' : ''} ${on && l === active ? 'active' : ''}`} aria-pressed={on} lang={l}
            aria-label={`${LANGUAGES[l].name}${on ? (langs.length > 1 ? `, on, spoken ${order === 0 ? 'first' : 'second'}` : ', on') : ', off'}${noVoice(l) ? '. No voice for this language on this device' : ''}`}
            onClick={() => tap(l)}>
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
      <button type="button" className="lang-chip" aria-expanded={open} aria-controls="lang-more" onClick={() => setOpen((o) => !o)}
        aria-label="More language options">{open ? '✕' : '⋯'}</button>
      {open && (
        <div id="lang-more" className="lang-more" role="region" aria-label="Language options">
          {suggested && (
            <button type="button" className={`btn small ${suggested.join() === langs.join() ? '' : 'secondary'}`}
              onClick={() => { setLanguages(suggested, suggested[0]); setOpen(false) }}>
              Home languages{child ? ` (${child.name})` : ''}: {pairLabel(suggested)}
            </button>
          )}
          {LANG_CODES.map((l) => (
            <button key={l} type="button" lang={l} className={`btn small ${langs.join() === l ? '' : 'secondary'}`}
              onClick={() => { setLanguages([l], l); setOpen(false) }}>Only {LANGUAGES[l].nativeName}</button>
          ))}
          <p className="muted small-print" style={{ margin: 0, flexBasis: '100%' }}>
            {SIGN_LANGUAGE_FOLLOWS_SPOKEN
              ? `Signs follow the language: ${langs.map((l) => `${LANGUAGES[l].nativeName} = ${LANGUAGES[l].signLanguage}`).join(' · ')}.`
              : 'Signs are in ASL for now, even when two spoken languages are on.'}
            {!speechAvailable() && ' This browser can\'t speak out loud.'}
            {langs.filter(noVoice).map((l) => ` No ${LANGUAGES[l].name} voice on this device: add one in the device's text-to-speech settings.`).join('')}
          </p>
        </div>
      )}
    </div>
  )
}
