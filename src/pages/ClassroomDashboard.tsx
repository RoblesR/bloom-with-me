import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { classroom as defaultBackend, roles as defaultRoles } from '../lib/cloud/cloud'
import type { ClassroomBackend } from '../lib/classroom/backend'
import type { RolesBackend } from '../lib/roles/backend'
import { attendance, demosToCsv, startOfWeek } from '../lib/classroom/log'
import type { Classroom, Demonstration, RosterStudent } from '../lib/classroom/types'
import type { StudentLinkCode } from '../lib/roles/types'
import { EmailCodeForm } from '../components/roles/EmailCodeForm'
import { classroomJoinEmail } from '../lib/mail/bloomEmail'
import './roles.css'

const fmt = (t: number | null) => (t ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '—')

/** Teacher dashboard: classrooms, join codes, who has/hasn't gone up today or this week, CSV export. */
export function ClassroomDashboard({ backend = defaultBackend, rolesBackend = defaultRoles }: { backend?: ClassroomBackend; rolesBackend?: RolesBackend }) {
  const [rooms, setRooms] = useState<Classroom[]>([])
  const [roomId, setRoomId] = useState<string>('')
  const [name, setName] = useState('')
  const [roster, setRoster] = useState<RosterStudent[]>([])
  const [demos, setDemos] = useState<Demonstration[]>([])
  const [codes, setCodes] = useState<Record<string, StudentLinkCode[]>>({})
  const [range, setRange] = useState<'week' | '30d'>('week')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadRooms = useCallback(async () => {
    try { const r = await backend.listClassrooms(); setRooms(r); setRoomId((cur) => cur || r[0]?.id || '') } catch (e) { setError((e as Error).message) }
  }, [backend])
  useEffect(() => { loadRooms() }, [loadRooms])

  const since = range === 'week' ? startOfWeek(Date.now()) : Date.now() - 30 * 86_400_000
  const loadRoom = useCallback(async () => {
    if (!roomId) return
    try {
      const students = await backend.roster(roomId)
      setRoster(students)
      setDemos(await backend.listDemos(roomId, Math.min(since, startOfWeek(Date.now()))))
      const entries = await Promise.all(students.map(async (s) => {
        const list = await rolesBackend.listStudentLinkCodes({ ownerId: s.parentId, childId: s.childId, displayName: s.displayName }).catch(() => [] as StudentLinkCode[])
        return [`${s.parentId}:${s.childId}`, list] as const
      }))
      setCodes(Object.fromEntries(entries))
    } catch (e) { setError((e as Error).message) }
  }, [backend, rolesBackend, roomId, since])
  useEffect(() => { loadRoom() }, [loadRoom])

  const att = useMemo(() => attendance(roster, demos), [roster, demos])
  const room = rooms.find((r) => r.id === roomId)

  const exportCsv = () => {
    const csv = demosToCsv(demos.filter((d) => d.at >= since), roster)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `${(room?.name ?? 'classroom').replace(/[^\w-]+/g, '_')}-demonstrations.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="weekly-assignments-h" data-testid="classroom-weekly">
        <h2 id="weekly-assignments-h" style={{ margin: 0 }}>📅 Weekly assignments</h2>
        <p className="muted" style={{ margin: 0 }}>Plan what students practice each day, Monday–Friday or Monday–Thursday. Use the same assignment all week, or repeat the week if it was not learned yet.</p>
        <div className="row"><Link className="btn" to="/homework?weekly=1">Open weekly assignments</Link></div>
      </section>
      <h1>Classroom</h1>
      {backend.mode === 'demo' && <p className="notice">Demo mode: classrooms, students and logs stay on this device. With Supabase, only accounts listed as teachers can open this page.</p>}
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{error}</p>}
      {notice && <p role="status" className="roles-ok">{notice}</p>}
      <div className="card row">
        {rooms.length > 0 && (
          <label className="row" style={{ flexDirection: 'row' }}>Class
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          </label>
        )}
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { const r = await backend.createClassroom(name); setName(''); setRoomId(r.id); loadRooms() } catch (err) { setError((err as Error).message) } }}>
          <label><span className="sr-only">New class name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="New class name, e.g. Room 4" maxLength={80} /></label>
          <button className="btn small" type="submit">Create class</button>
        </form>
      </div>

      {room && (
        <>
          <div className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>{room.name}</h2>
              <Link className="btn" to={`/classroom/${room.id}/screen`}>Open big-screen mode</Link>
            </div>
            <p>Join code for parents: <strong className="join-code">{room.joinCode}</strong>. Parents enter it on their <em>Children</em> page and give consent. Only children whose parent consented appear here.</p>
            <EmailCodeForm
              idPrefix="class-join"
              label="Parent email"
              build={(to) => classroomJoinEmail({ to, className: room.name, joinCode: room.joinCode })}
              onSent={(how, to) => setNotice(how === 'smtp' ? `Join code emailed to ${to}.` : `Ready-to-send email opened for ${to}.`)}
            />
          </div>

          <div className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Who has gone up</h2>
              <div className="row">
                <label className="row" style={{ flexDirection: 'row' }}>Export
                  <select value={range} onChange={(e) => setRange(e.target.value as 'week' | '30d')}><option value="week">This week</option><option value="30d">Last 30 days</option></select>
                </label>
                <button type="button" className="btn small secondary" onClick={exportCsv} disabled={!demos.length}>Download CSV</button>
              </div>
            </div>
            <div className="row">
              <p><strong>Not yet today ({att.notYetToday.length}):</strong> {att.notYetToday.map((s) => s.displayName).join(', ') || 'everyone has gone! 🎉'}</p>
              <p><strong>Not yet this week ({att.notYetThisWeek.length}):</strong> {att.notYetThisWeek.map((s) => s.displayName).join(', ') || 'everyone! 🎉'}</p>
            </div>
            <table>
              <thead><tr><th>Student</th><th>Link code</th><th>Today</th><th>This week</th><th>Last turn</th><th>Last result</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {att.rows.map((r) => {
                  const active = codes[`${r.student.parentId}:${r.student.childId}`] ?? []
                  return (
                  <tr key={r.student.childId}>
                    <td>{r.student.displayName}</td>
                    <td>
                      {active.length === 0 ? <span className="muted">No active code</span> : active.map((c) => (
                        <div key={c.code} className="row" style={{ gap: '.35rem' }}>
                          <code className="join-code" style={{ fontSize: '1rem' }}>{c.code}</code>
                          <span className="muted">{c.source === 'parent' ? 'parent' : 'teacher'}</span>
                          <button type="button" className="btn small secondary" onClick={async () => {
                            try { await navigator.clipboard.writeText(c.code); setNotice(`Copied ${r.student.displayName}'s link code ${c.code}.`) } catch { setNotice(`Copy this code: ${c.code}`) }
                          }}>Copy</button>
                        </div>
                      ))}
                    </td>
                    <td>{r.today}</td><td>{r.week}</td><td>{fmt(r.lastAt)}</td>
                    <td>{r.lastOutcome === 'success' ? '⭐ Did it' : r.lastOutcome === 'needs-help' ? 'Needs help' : '—'}</td>
                    <td><button type="button" className="btn small secondary" onClick={async () => { if (confirm(`Remove ${r.student.displayName} from ${room.name}?`)) { await backend.removeStudent(room.id, r.student.childId); loadRoom() } }}>Remove</button></td>
                  </tr>
                  )
                })}
                {!att.rows.length && <tr><td colSpan={7}>No students yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
