import { useState } from 'react'
import { loadSettings, saveSettings, type Settings as S } from '../lib/settings'
import { TOLERANCE, type ToleranceLevel } from '../lib/trace/tracer'

export function Settings() {
  const [s, setS] = useState<S>(loadSettings)
  const update = (patch: Partial<S>) => { const n = { ...s, ...patch }; setS(n); saveSettings(n) }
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
    </div>
  )
}
