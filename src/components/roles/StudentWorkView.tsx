import type { DailyWorkLog, StudentWork } from '../../lib/roles/types'
import { REVIEW_LABEL, STAFF_ROLE_SHORT_LABEL } from '../../lib/roles/types'
import { SESSION_STATUS_LABEL, sessionActualEnd, sessionEnd, sessionStart, sessionStatus, todayDateKey } from '../../lib/roles/work'
import { useNow } from '../../lib/roles/useNow'

const SIGNAL: Record<string, string> = { 'no-response': 'No response', 'quick-exit': 'Tapped away fast', repeat: 'Repeated' }
export const when = (t: number | null | undefined) =>
  t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'

const timeOnly = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const formatDateKey = (dateKey: string) => {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  return new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' })
}

/** "8:30 AM – 11:30 AM": scheduled start to the actual end (earlier if signed out / handed off early). */
export const sessionTimeRange = (log: DailyWorkLog) => `${timeOnly(sessionStart(log))} – ${timeOnly(sessionActualEnd(log))}`

function SessionRow({ log, now }: { log: DailyWorkLog; now: number }) {
  const status = sessionStatus(log, now)
  const scheduled = sessionEnd(log)
  const actual = sessionActualEnd(log)
  return (
    <li className="roles-today-item">
      <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
        <strong>{log.staffDisplayName}</strong>
        <span className={`roles-role-badge ${log.staffRole}`}>{STAFF_ROLE_SHORT_LABEL[log.staffRole]}</span>
        <span className="roles-session-time">{sessionTimeRange(log)}</span>
        <span className={`roles-session-status ${status}`}>{SESSION_STATUS_LABEL[status]}</span>
      </div>
      {(log.endReason === 'handoff' || log.endReason === 'manual' || log.endReason === 'cutoff' || log.endReason === 'teacher') && actual < scheduled && (
        <span className="muted" style={{ fontSize: '.85rem' }}>
          {log.endReason === 'handoff' ? 'Handed off' : log.endReason === 'cutoff' ? 'Signed out at the after-school cutoff' : log.endReason === 'teacher' ? 'Signed out by the teacher' : 'Signed out early'} at {timeOnly(actual)}{log.endNote ? ` · ${log.endNote}` : ''} (scheduled until {timeOnly(scheduled)})
        </span>
      )}
    </li>
  )
}

/** One child's work, read-only: daily BII/teacher session history, tracing, weekly homework, confusion flags and staff reviews. */
export function StudentWorkView({ work, childName }: { work: StudentWork; childName?: string }) {
  const latest = work.reviews[0]
  const today = todayDateKey()
  const logs = work.dailyLogs ?? []
  const now = useNow()
  const byStart = (a: DailyWorkLog, b: DailyWorkLog) => sessionStart(a) - sessionStart(b)
  const todayLogs = logs.filter((l) => l.workDate === today).sort(byStart)
  const recentLogs = logs.filter((l) => l.workDate !== today).slice(0, 20).sort((a, b) => b.workDate.localeCompare(a.workDate) || byStart(a, b))
  const headingLabel = childName ? `Who worked with ${childName} today` : 'Who worked with this student today'

  return (
    <div className="roles-work">
      <section className="card stack roles-panel roles-panel-wide" aria-labelledby="w-today">
        <h3 id="w-today">🤝 {headingLabel}</h3>
        {todayLogs.length > 0 ? (
          <ul className="roles-today-list" aria-label="Staff who worked with this student today">
            {todayLogs.map((log) => <SessionRow key={log.id} log={log} now={now} />)}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>No teacher or BII has connected today yet.</p>
        )}
        {recentLogs.length > 0 && (
          <div className="stack" style={{ gap: '.35rem' }}>
            <strong className="muted" style={{ fontSize: '.9rem' }}>Recent days</strong>
            <ul className="roles-history">
              {recentLogs.map((log) => (
                <li key={log.id}>
                  <strong>{formatDateKey(log.workDate)}</strong> · {log.staffDisplayName}{' '}
                  <span className={`roles-role-badge small ${log.staffRole}`}>{STAFF_ROLE_SHORT_LABEL[log.staffRole]}</span>{' '}
                  · {sessionTimeRange(log)} · {SESSION_STATUS_LABEL[sessionStatus(log, now)]}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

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
