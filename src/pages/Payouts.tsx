import { useCallback, useEffect, useMemo, useState } from 'react'
import { activityCounts, addPayout, listPayouts, listSessions, listSigners, removePayout } from '../lib/signers/store'
import { summarize, type ActivityCounts } from '../lib/signers/payouts'
import type { FeaturedSigner, PayoutEntry, SignerSession } from '../lib/signers/types'

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** Admin-only record keeping for signer sessions. No payments are made from here. */
export function Payouts() {
  const [signers, setSigners] = useState<FeaturedSigner[]>([])
  const [sessions, setSessions] = useState<SignerSession[]>([])
  const [entries, setEntries] = useState<PayoutEntry[]>([])
  const [activity, setActivity] = useState<ActivityCounts>({})
  const [signerId, setSignerId] = useState('')
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'))
  const [hours, setHours] = useState('1')
  const [rate, setRate] = useState('')
  const [bonus, setBonus] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [note, setNote] = useState('')

  const refresh = useCallback(async () => {
    setSigners(await listSigners()); setSessions(await listSessions()); setEntries(await listPayouts()); setActivity(await activityCounts())
  }, [])
  useEffect(() => { refresh() }, [refresh])
  const signer = signers.find((s) => s.id === signerId)
  useEffect(() => { if (signer) setRate(String(signer.hourlyRate)) }, [signer])
  const rows = useMemo(() => summarize(entries, signers, activity), [entries, signers, activity])

  const csv = () => {
    const lines = ['signer,period,hours,base,manual_bonus,rule_bonus,total', ...rows.map((r) => [r.signerName, r.periodLabel, r.hours, r.base, r.manualBonus, r.ruleBonus, r.total].join(','))]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }))
    a.download = 'bloom-signer-payouts.csv'; a.click(); URL.revokeObjectURL(a.href)
  }

  return (
    <div className="stack">
      <h1>Signer payouts tracker</h1>
      <p className="notice">
        <strong>Record keeping only.</strong> Nothing here sends money. Pay periods run twice a month (1st–15th and 16th–end).
        Handle contractor agreements, W-9s/1099s, and talent/video releases with the board treasurer.
      </p>
      <form className="card stack" onSubmit={async (e) => {
        e.preventDefault(); if (!signerId) return
        await addPayout({ signerId, date, hours: Number(hours) || 0, rate: Number(rate) || 0, bonus: bonus ? Number(bonus) : undefined, sessionId: sessionId || undefined, note: note || undefined })
        setBonus(''); setNote(''); setSessionId(''); refresh()
      }}>
        <h2>Log a session</h2>
        <div className="row">
          <label>Signer<select value={signerId} onChange={(e) => setSignerId(e.target.value)} required><option value="">Choose…</option>{signers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Session (optional)<select value={sessionId} onChange={(e) => { setSessionId(e.target.value); const s = sessions.find((x) => x.id === e.target.value); if (s) { setDate(s.date); setHours(String(s.hours)) } }}>
            <option value="">—</option>{sessions.filter((s) => s.signerId === signerId).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label>Hours<input type="number" step="0.25" min={0} value={hours} onChange={(e) => setHours(e.target.value)} required /></label>
          <label>Rate ($/h)<input type="number" step="5" min={0} value={rate} onChange={(e) => setRate(e.target.value)} required /></label>
          <label>Bonus ($, optional)<input type="number" step="1" min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} /></label>
        </div>
        <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn" type="submit">Log it</button>
      </form>
      <section className="card stack">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2>By pay period</h2><button className="btn small secondary" onClick={csv} disabled={!rows.length}>Download CSV</button></div>
        {rows.length === 0 ? <p className="muted">Nothing logged yet.</p> : (
          <table>
            <thead><tr><th>Signer</th><th>Period</th><th>Hours</th><th>Base</th><th>Manual bonus</th><th>Rule bonus</th><th>Total</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.signerId + r.period}><td>{r.signerName}</td><td>{r.periodLabel}</td><td>{r.hours}</td><td>{money(r.base)}</td><td>{money(r.manualBonus)}</td><td>{money(r.ruleBonus)}</td><td><strong>{money(r.total)}</strong></td></tr>)}</tbody>
          </table>
        )}
      </section>
      <section className="card stack">
        <h2>All entries</h2>
        <table>
          <thead><tr><th>Date</th><th>Signer</th><th>Hours</th><th>Rate</th><th>Bonus</th><th>Note</th><th></th></tr></thead>
          <tbody>{[...entries].sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
            <tr key={e.id}><td>{e.date}</td><td>{signers.find((s) => s.id === e.signerId)?.name ?? '—'}</td><td>{e.hours}</td><td>{money(e.rate)}</td><td>{e.bonus ? money(e.bonus) : ''}</td><td>{e.note}</td>
              <td><button className="btn small secondary" onClick={async () => { await removePayout(e.id); refresh() }}>Delete</button></td></tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  )
}
