import type { StudentWork } from '../../lib/roles/types'
import { REVIEW_LABEL } from '../../lib/roles/types'

const SIGNAL: Record<string, string> = { 'no-response': 'No response', 'quick-exit': 'Tapped away fast', repeat: 'Repeated' }
export const when = (t: number | null | undefined) =>
  t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'

/** One child's work, read-only: tracing, weekly homework, confusion flags and staff reviews. */
export function StudentWorkView({ work }: { work: StudentWork }) {
  const latest = work.reviews[0]
  return (
    <div className="roles-work">
      <section className="card stack roles-panel" aria-labelledby="w-tracing">
        <h3 id="w-tracing">✍️ Tracing</h3>
        <div className="roles-stats">
          <div><strong>{work.tracing.letters}</strong><span>letters</span></div>
          <div><strong>{work.tracing.words}</strong><span>words</span></div>
          <div><strong>{work.tracing.distinctWords.length}</strong><span>different words</span></div>
        </div>
        {work.tracing.distinctWords.length > 0
          ? <ul className="roles-chips" aria-label="Words traced">{work.tracing.distinctWords.map((w) => <li key={w}>{w}</li>)}</ul>
          : <p className="muted">No whole words traced yet.</p>}
        <p className="muted">Last traced: {when(work.tracing.lastAt)}</p>
      </section>

      <section className="card stack roles-panel" aria-labelledby="w-homework">
        <h3 id="w-homework">📝 Homework</h3>
        {work.homework.length === 0 ? <p className="muted">No weekly lesson cards finished yet.</p> : (
          <ul className="roles-weeks">
            {work.homework.map((h) => (
              <li key={h.week}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong>Week {h.week}</strong>
                  <span>{h.done}{h.total ? ` of ${h.total}` : ''} cards</span>
                </div>
                {h.total ? <div className="roles-bar" role="progressbar" aria-label={`Week ${h.week} progress`} aria-valuemin={0} aria-valuemax={h.total} aria-valuenow={h.done}><span style={{ width: `${Math.min(100, (100 * h.done) / h.total)}%` }} /></div> : null}
                {h.words.length > 0 && <ul className="roles-chips small">{h.words.map((w, i) => <li key={`${w}-${i}`}>{w}</li>)}</ul>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card stack roles-panel" aria-labelledby="w-confusion">
        <h3 id="w-confusion">🚩 Confusion flags</h3>
        {work.confusion.total === 0 ? <p className="muted">No phrases flagged. 🎉</p> : (
          <>
            <div className="roles-stats">
              {Object.entries(work.confusion.bySignal).map(([k, n]) => <div key={k} className={n ? 'flagged' : ''}><strong>{n}</strong><span>{SIGNAL[k]}</span></div>)}
            </div>
            <table className="roles-table">
              <thead><tr><th>Phrase</th><th>Signal</th><th>When</th></tr></thead>
              <tbody>{work.confusion.recent.map((e) => <tr key={e.id}><td>{e.phrase}</td><td>{SIGNAL[e.signal]}</td><td>{when(e.timestamp)}</td></tr>)}</tbody>
            </table>
          </>
        )}
      </section>

      <section className="card stack roles-panel" aria-labelledby="w-review">
        <h3 id="w-review">⭐ Staff review</h3>
        {latest
          ? <p><span className={`roles-status ${latest.status}`}>{REVIEW_LABEL[latest.status]}</span> by {latest.reviewerName}, {when(latest.at)}</p>
          : <p className="muted">Not reviewed yet.</p>}
        {work.reviews.length > 1 && (
          <ul className="roles-history">{work.reviews.slice(1, 6).map((r) => <li key={r.id}>{REVIEW_LABEL[r.status]} · {r.reviewerName} · {when(r.at)}</li>)}</ul>
        )}
      </section>
    </div>
  )
}
