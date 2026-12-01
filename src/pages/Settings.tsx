import { useState } from 'react'
import { loadSettings, saveSettings, type Settings as S } from '../lib/settings'
import { TOLERANCE, type ToleranceLevel } from '../lib/trace/tracer'
import { loadSpeed, saveSpeed, SPEEDS, type SignSpeed } from '../lib/sign/steps'

export function Settings() {
  const [s, setS] = useState<S>(loadSettings)
  const update = (patch: Partial<S>) => { const n = { ...s, ...patch }; setS(n); saveSettings(n) }
  const [speed, setSpeed] = useState<SignSpeed>(loadSpeed)
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1>Grown-up settings</h1>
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
        <p className="muted" style={{ margin: 0 }}>For every word: trace each letter, then the letters are fingerspelled, then praise, then the word's sign, then the word is said out loud. With two spoken languages on (top bar 🗣), each step runs in the first language and then the second, with that language's sign language (English = ASL, Spanish = LSM, Chinese = CSL).</p>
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
      </section>
    </div>
  )
}
