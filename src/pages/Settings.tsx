import { useEffect, useState } from 'react'
import { loadSettings, saveSettings, type Settings as S } from '../lib/settings'
import { TOLERANCE, type ToleranceLevel } from '../lib/trace/tracer'
import { loadSpeed, saveSpeed, SPEEDS, type SignSpeed } from '../lib/sign/steps'
import { useSession } from '../lib/auth/Session'
import { LANG_CODES, LANGUAGES, type LangCode } from '../lib/i18n/languages'
import { DEFAULT_PRAISE, PRAISE_MAX_LEN, applyPraise, loadPraiseLines, praiseHint, savePraiseLines } from '../lib/i18n/praiseLines'
import { useNavigate } from 'react-router-dom'
import { auth } from '../lib/cloud/cloud'
import { EmergencyAlertSection } from '../components/EmergencyAlertSection'

export function Settings() {
  const { isAdmin, parent, signOut } = useSession()
  const navigate = useNavigate()
  const [s, setS] = useState<S>(loadSettings)
  const update = (patch: Partial<S>) => { const n = { ...s, ...patch }; setS(n); saveSettings(n) }
  const [speed, setSpeed] = useState<SignSpeed>(loadSpeed)
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1>Grown-up settings</h1>
      <section className="card stack" aria-label="Account">
        <h2>Your account</h2>
        <p>{parent ? <>Signed in as <strong>{parent.email}</strong>. You stay signed in on this device until you sign out.</> : 'Not signed in.'}</p>
        <div className="row"><button type="button" className="btn secondary" onClick={() => { void signOut() }}>Sign out of this device</button></div>
        {auth.requestPasswordReset && parent && (
          <p><button type="button" className="linkish" onClick={async () => {
            if (!window.confirm('This will sign you out so you can reset your password. Continue?')) return
            const email = parent.email
            await signOut()
            navigate(`/forgot-password?email=${encodeURIComponent(email)}`)
          }}>Forgot password?</button></p>
        )}
      </section>
      {parent && <EmergencyAlertSection />}
      <section className="card stack">
        <h2>Letter tracing</h2>
        <fieldset className="stack" style={{ border: 'none', padding: 0 }}>
          <legend style={{ fontWeight: 700 }}>How close to the letter path a finger must stay</legend>
          <div className="row" role="radiogroup">
            {(Object.keys(TOLERANCE) as ToleranceLevel[]).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={s.traceTolerance === t}
                className={`btn ${s.traceTolerance === t ? '' : 'secondary'}`} onClick={() => update({ traceTolerance: t })}>
                {t === 'gentle' ? 'Gentle (wide path)' : t === 'normal' ? 'Normal' : 'Tight (narrow path)'}
              </button>
            ))}
          </div>
        </fieldset>
        <label>Snap to the line: {Math.round(s.traceSnap * 100)}%
          <input type="range" min={0} max={1} step={0.1} value={s.traceSnap} onChange={(e) => update({ traceSnap: Number(e.target.value) })} />
          <span className="muted" style={{ fontWeight: 400 }}>Higher snap pulls ink onto the letter, which helps kids with motor challenges.</span>
        </label>
        <fieldset className="row" style={{ border: 'none', padding: 0 }}>
          <legend style={{ fontWeight: 700 }}>Letters</legend>
          <button type="button" className={`btn ${s.traceCase === 'upper' ? '' : 'secondary'}`} aria-pressed={s.traceCase === 'upper'} onClick={() => update({ traceCase: 'upper' })}>ABC uppercase</button>
          <button type="button" className={`btn ${s.traceCase === 'lower' ? '' : 'secondary'}`} aria-pressed={s.traceCase === 'lower'} onClick={() => update({ traceCase: 'lower' })}>abc lowercase</button>
        </fieldset>
      </section>
      <section className="card stack">
        <h2>Spelling and signing words</h2>
        <p className="muted" style={{ margin: 0 }}>For every word: trace each letter, then the letters are fingerspelled, then praise, then the word's sign, then the word is said out loud. With two spoken languages on (top bar 🗣), spoken letters, praise and the word are said in the first language and then the second. For now the fingerspell and word-sign steps are ASL only, once, not ASL followed by LSM or CSL.</p>
        <label style={{ flexDirection: 'row', alignItems: 'center' }}>
          <input type="checkbox" checked={s.announceLetters} onChange={(e) => update({ announceLetters: e.target.checked })} style={{ width: 28, minHeight: 28 }} />
          Say each letter out loud as it is traced (in each spoken language)
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center' }}>
          <input type="checkbox" checked={s.celebrateAnimations !== false} onChange={(e) => update({ celebrateAnimations: e.target.checked })} style={{ width: 28, minHeight: 28 }} />
          Celebration animation (a short hop on the picture when the word is finished)
        </label>
        <label>Pause between steps: {(s.stepPauseMs / 1000).toFixed(1)} s
          <input type="range" min={0} max={3000} step={100} value={s.stepPauseMs} onChange={(e) => update({ stepPauseMs: Number(e.target.value) })} aria-label="Pause between steps in milliseconds" />
          <span className="muted" style={{ fontWeight: 400 }}>A longer pause gives your child more time to watch and process each step.</span>
        </label>
        <fieldset className="row" style={{ border: 'none', padding: 0 }}>
          <legend style={{ fontWeight: 700 }}>Slow mode (signs, letter cards, speech and pauses)</legend>
          {SPEEDS.map((v) => (
            <button key={v} type="button" className={`btn ${v === speed ? '' : 'secondary'}`} aria-pressed={v === speed} onClick={() => { setSpeed(v); saveSpeed(v) }}>
              {v === 1 ? 'Normal' : v === 0.75 ? 'Slow' : 'Slower'} ({v}x)
            </button>
          ))}
        </fieldset>
        {parent && isAdmin && <PraiseLinesEditor />}
      </section>
    </div>
  )
}

/** One editable praise line per supported spoken language. Admins only (in demo mode, the signed-in adult). */
function PraiseLinesEditor() {
  const [lines, setLines] = useState<Record<LangCode, string>>(() => ({ ...DEFAULT_PRAISE }))
  const [hints, setHints] = useState<Partial<Record<LangCode, string>>>({})
  const [status, setStatus] = useState('')
  useEffect(() => { loadPraiseLines().then(setLines) }, [])

  const setLine = (lang: LangCode, value: string) => {
    const cut = value.slice(0, PRAISE_MAX_LEN)
    setLines((cur) => ({ ...cur, [lang]: cut }))
    setHints((cur) => ({ ...cur, [lang]: praiseHint(cut) ?? undefined }))
    setStatus('')
  }
  const saveOne = async (lang: LangCode) => {
    const hint = praiseHint(lines[lang])
    if (hint) { setHints((cur) => ({ ...cur, [lang]: hint })); return }
    const result = await savePraiseLines({ [lang]: lines[lang] })
    if (!result.ok) { setHints((cur) => ({ ...cur, [lang]: result.hint })); return }
    setLines(result.lines)
    setHints((cur) => ({ ...cur, [lang]: undefined }))
    setStatus(`Saved the ${LANGUAGES[lang].name} praise line.`)
  }
  const resetOne = async (lang: LangCode) => {
    setLine(lang, DEFAULT_PRAISE[lang])
    const result = await savePraiseLines({ [lang]: DEFAULT_PRAISE[lang] })
    if (result.ok) {
      setLines(result.lines)
      setHints((cur) => ({ ...cur, [lang]: undefined }))
      setStatus(`Reset the ${LANGUAGES[lang].name} praise line to the default.`)
    }
  }

  return (
    <fieldset className="stack praise-settings" style={{ border: 'none', padding: 0 }}>
      <legend style={{ fontWeight: 700 }}>Praise line after a word is spelled</legend>
      <p className="muted" style={{ margin: 0 }}>This is what is said after the letters are fingerspelled, in each spoken language, before the word&apos;s sign. Use {'{word}'} where the spelled word should go. Every device uses the same lines.</p>
      {LANG_CODES.map((lang) => (
        <div key={lang} className="stack praise-lang" style={{ gap: '.35rem' }}>
          <label htmlFor={`praise-${lang}`}>{LANGUAGES[lang].name} ({LANGUAGES[lang].nativeName})
            <input id={`praise-${lang}`} lang={lang} value={lines[lang]} maxLength={PRAISE_MAX_LEN}
              onChange={(e) => setLine(lang, e.target.value)}
              onBlur={() => saveOne(lang)} />
          </label>
          <p className="muted" style={{ margin: 0 }} aria-live="polite">Preview: {applyPraise(lines[lang], 'apple')}</p>
          {hints[lang] && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{hints[lang]}</p>}
          <button type="button" className="btn small secondary" onClick={() => resetOne(lang)}>Reset to default</button>
        </div>
      ))}
      {status && <p className="muted" role="status" style={{ margin: 0 }}>{status}</p>}
    </fieldset>
  )
}
