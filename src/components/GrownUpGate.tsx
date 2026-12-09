import { useState } from 'react'

/** A small "ask a grown-up" check (a times-table question) in front of anything a child must not reach. */
export function GrownUpGate({ onPass, onCancel, reason = 'To contribute a sign clip' }: { onPass: () => void; onCancel: () => void; reason?: string }) {
  const [[a, b]] = useState<[number, number]>(() => [6 + Math.floor(Math.random() * 4), 6 + Math.floor(Math.random() * 4)])
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState(false)
  return (
    <div className="clip-dialog-backdrop">
      <form className="clip-dialog card stack" role="dialog" aria-modal="true" aria-labelledby="gate-h" style={{ maxWidth: 420 }}
        onSubmit={(e) => { e.preventDefault(); if (Number(answer.trim()) === a * b) onPass(); else { setWrong(true); setAnswer('') } }}>
        <h2 id="gate-h" style={{ margin: 0 }}>Grown-ups only</h2>
        <p style={{ margin: 0 }}>{reason}, please answer: what is {a} × {b}?</p>
        <label>Answer<input inputMode="numeric" autoComplete="off" value={answer} onChange={(e) => setAnswer(e.target.value)} autoFocus /></label>
        {wrong && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>Not quite. Try again.</p>}
        <div className="row">
          <button className="btn" type="submit" disabled={!answer.trim()}>Continue</button>
          <button className="btn secondary" type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
