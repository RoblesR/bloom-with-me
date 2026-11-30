import { useEffect, useMemo, useState } from 'react'
import { inRange, listConfusion, toCsv, type ConfusionEvent } from '../lib/confusion/confusion'

const LABEL: Record<ConfusionEvent['signal'], string> = {
  'no-response': 'No response',
  'quick-exit': 'Tapped away fast',
  repeat: 'Repeated',
}

function quarterStart(d = new Date()) {
  const q = Math.floor(d.getMonth() / 3) * 3
  return new Date(d.getFullYear(), q, 1).toLocaleDateString('en-CA')
}

/** Parent-only review of phrases that may not have landed, plus CSV for progress and grant reports. */
export function Review() {
  const [events, setEvents] = useState<ConfusionEvent[]>([])
  const [from, setFrom] = useState(quarterStart())
  const [to, setTo] = useState(new Date().toLocaleDateString('en-CA'))
  useEffect(() => { listConfusion().then(setEvents) }, [])
  const shown = useMemo(() => inRange(events, from, to), [events, from, to])

  const byPhrase = useMemo(() => {
    const m = new Map<string, number>()
    shown.forEach((e) => m.set(e.phrase, (m.get(e.phrase) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [shown])

  const download = () => {
    const blob = new Blob([toCsv(shown)], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bloom-confusion-${from}-to-${to}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="stack">
      <h1>Parent review</h1>
      <p>Phrases that may not have landed: no answer, a quick tap away, or the same phrase again. Children never see this page.</p>
      <div className="row card">
        <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn" onClick={download} disabled={!shown.length}>Download CSV</button>
      </div>
      {byPhrase.length > 0 && (
        <section className="card">
          <h2>Phrases to practice</h2>
          <ul>{byPhrase.map(([p, n]) => <li key={p}><strong>{p}</strong>: {n} {n === 1 ? 'time' : 'times'}</li>)}</ul>
        </section>
      )}
      {shown.length === 0 ? <p className="muted">Nothing logged in this date range.</p> : (
        <table>
          <caption className="sr-only">Confusion signals</caption>
          <thead><tr><th>When</th><th>Child</th><th>Phrase</th><th>Signal</th></tr></thead>
          <tbody>{shown.map((e) => (
            <tr key={e.id}><td>{new Date(e.timestamp).toLocaleString()}</td><td>{e.childName}</td><td>{e.phrase}</td><td>{LABEL[e.signal]}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  )
}
