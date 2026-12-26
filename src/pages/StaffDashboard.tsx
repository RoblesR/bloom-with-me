import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { roles as defaultBackend } from '../lib/cloud/cloud'
import type { RolesBackend } from '../lib/roles/backend'
import { INVITE_DAYS, PARENT_CODE_ROOM_ID } from '../lib/roles/backend'
import { canOpenStaff, defaultSessionTimes, sessionStatus, studentKey, timeInputToMs, timeInputValue, todayDateKey, sessionTimesError } from '../lib/roles/work'
import { REVIEW_LABEL, STAFF_ROLE_LABEL, STAFF_ROLE_SHORT_LABEL, type DailyWorkLog, type Invite, type MyRoles, type ReviewStatus, type SessionTimes, type StaffMember, type StaffRole, type StudentLinkCode, type StudentRef, type StudentWork } from '../lib/roles/types'
import { DEFAULT_BII_CUTOFF, readBiiCutoff, writeBiiCutoff } from '../lib/roles/biiCutoff'
import { EmailCodeForm } from '../components/roles/EmailCodeForm'
import { parentLinkCodeEmail } from '../lib/mail/bloomEmail'
import { StudentWorkView, sessionTimeRange, when } from '../components/roles/StudentWorkView'
import { useNow } from '../lib/roles/useNow'
import { seedDemoClass } from '../lib/roles/demoSeed'
import { useSession } from '../lib/auth/Session'
import './roles.css'

/** Start time + end time pickers (local time). Start defaults to now, end to one hour later. */
function SessionTimeFields({ start, end, onStart, onEnd, idPrefix }: { start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void; idPrefix: string }) {
  return (
    <>
      <label htmlFor={`${idPrefix}-start`}>Start time
        <input id={`${idPrefix}-start`} type="time" value={start} onChange={(e) => onStart(e.target.value)} required />
      </label>
      <label htmlFor={`${idPrefix}-end`}>End time
        <input id={`${idPrefix}-end`} type="time" value={end} onChange={(e) => onEnd(e.target.value)} required />
      </label>
    </>
  )
}
const timesFrom = (start: string, end: string): SessionTimes => ({ startAt: timeInputToMs(start), endAt: timeInputToMs(end) })
const defaultInputs = () => { const t = defaultSessionTimes(); return { start: timeInputValue(t.startAt), end: timeInputValue(t.endAt) } }

const initials = (n: string) => n.trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()

/** Staff (BII, teachers, staff): roster across their classes & parent-code connections, per-student drill-down and review. Admins also manage staff. */
export function StaffDashboard({ backend = defaultBackend }: { backend?: RolesBackend }) {
  const { parent } = useSession()
  const [me, setMe] = useState<MyRoles | null>(null)
  const [rooms, setRooms] = useState<{ id: string; name: string }[]>([])
  const [roster, setRoster] = useState<StudentRef[]>([])
  const [work, setWork] = useState<Record<string, StudentWork>>({})
  const [room, setRoom] = useState('all')
  const [query, setQuery] = useState('')
  const [parentCode, setParentCode] = useState('')
  const [connectTimes, setConnectTimes] = useState(defaultInputs)
  const now = useNow()
  const [connecting, setConnecting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [params, setParams] = useSearchParams()
  const [cutoff, setCutoff] = useState(readBiiCutoff)
  const selectedKey = params.get('student')

  const load = useCallback(async () => {
    try {
      const r = await backend.myRoles(); setMe(r)
      if (!canOpenStaff(r)) return
      await backend.applyBiiDailyCutoff(Date.now(), readBiiCutoff()).catch(() => 0)
      const [rs, st] = await Promise.all([backend.staffClassrooms(), backend.staffRoster()])
      setRooms(rs); setRoster(st)
      const entries = await Promise.all(st.map(async (s) => [studentKey(s), await backend.studentWork(s).catch(() => null)] as const))
      setWork(Object.fromEntries(entries.filter((e) => e[1]) as [string, StudentWork][]))
    } catch (e) { setError((e as Error).message) }
  }, [backend])
  useEffect(() => { load() }, [load, parent?.id])
  // Live check: when one of my parent-code sessions passes its end time, refresh so that student drops off my active roster.
  const myLiveKey = useMemo(() => {
    const meId = parent?.id
    return roster.filter((s) => s.classroomId === PARENT_CODE_ROOM_ID).map((s) => {
      const logs = work[studentKey(s)]?.dailyLogs
      const live = !logs || logs.some((l) => l.staffUserId === meId && sessionStatus(l, now) !== 'signed-out')
      return live ? '1' : '0'
    }).join('')
  }, [roster, work, now, parent?.id])
  useEffect(() => { if (myLiveKey.includes('0')) load() }, [myLiveKey, load])

  const hasParentCodeStudents = roster.some((s) => s.classroomId === PARENT_CODE_ROOM_ID)
  const shown = useMemo(() => roster.filter((s) => (room === 'all' || s.classroomId === room) && s.displayName.toLowerCase().includes(query.trim().toLowerCase())), [roster, room, query])
  const selected = roster.find((s) => studentKey(s) === selectedKey) ?? null
  const today = todayDateKey()

  if (!me) return <p>Checking your staff access…</p>
  if (!canOpenStaff(me)) return (
    <div className="card stack" style={{ maxWidth: 640 }}>
      <h1>Staff only</h1>
      <p>This dashboard is for Bloom staff, BII and teachers. Ask a Bloom admin to add your account as staff.</p>
      <p>Parents and guardians: see your child's work on <Link to="/family">My child's progress</Link>.</p>
    </div>
  )

  const roleLabel = me.staff ? `${STAFF_ROLE_LABEL[me.staff.role]} · ${me.staff.allClasses ? 'all classes' : `${rooms.length} class${rooms.length === 1 ? '' : 'es'}`}` : 'Bloom admin · all classes'

  if (selected) return (
    <StudentDetail backend={backend} student={selected} onBack={() => { params.delete('student'); setParams(params); load() }} />
  )

  return (
    <div className="stack roles-page">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Staff dashboard</h1>
        <span className="badge">{roleLabel}</span>
      </div>
      {backend.mode === 'demo' && (
        <div className="notice stack" role="status">
          <p style={{ margin: 0 }}>Demo mode: this dashboard reads children on this device only. With Supabase, only accounts a Bloom admin made staff can open it, and they see only consented students in their classes or connected with a parent code.</p>
          {parent && <div><button type="button" className="btn small secondary" onClick={async () => { await seedDemoClass(parent.id); load() }}>Load a sample class</button></div>}
        </div>
      )}
      {error && <p role="alert" className="roles-error">{error}</p>}
      {notice && <p role="status" className="roles-ok">{notice}</p>}

      {(me.staff?.role === 'teacher' || me.isAdmin) && (
        <section className="card stack" aria-labelledby="bii-cutoff-h">
          <h2 id="bii-cutoff-h" style={{ margin: 0 }}>BII after-school sign-out</h2>
          <p style={{ margin: 0 }}>If a BII forgets to sign out, Bloom ends only that BII session after this local time (default {DEFAULT_BII_CUTOFF}). Parent and teacher accounts stay signed in.</p>
          <form className="row" onSubmit={(e) => {
            e.preventDefault()
            const next = writeBiiCutoff(cutoff)
            setCutoff(next)
            void backend.applyBiiDailyCutoff(Date.now(), next).then((n) => { setNotice(n ? `Signed out ${n} BII session${n === 1 ? '' : 's'} at the ${next} cutoff.` : `BII cutoff saved as ${next}.`); load() }).catch((err) => setError((err as Error).message))
          }}>
            <label>Cutoff time
              <input type="time" value={cutoff} onChange={(e) => setCutoff(e.target.value)} required />
            </label>
            <button className="btn small" type="submit">Save cutoff</button>
          </form>
        </section>
      )}

      <section className="card stack" aria-labelledby="connect-parent-code-h">
        <h2 id="connect-parent-code-h" style={{ margin: 0 }}>Connect to a student with a parent code</h2>
        <p style={{ margin: 0 }}>
          Enter the 8-character code a parent generated on <em>My child's progress</em> to connect under your own profile, with your session's start and end time. If another BII is still in an active session with that student, their session ends at your start time as a hand-off.
        </p>
        <form className="row" onSubmit={async (e) => {
          e.preventDefault(); setError(''); setNotice(''); setConnecting(true)
          try {
            const times = timesFrom(connectTimes.start, connectTimes.end)
            const bad = sessionTimesError(times)
            if (bad) { setError(bad); setConnecting(false); return }
            const conn = await backend.connectWithParentCode(parentCode, todayDateKey(), times)
            setParentCode('')
            setNotice(`Connected with ${conn.displayName} under your profile (${conn.staffDisplayName} · ${STAFF_ROLE_SHORT_LABEL[conn.staffRole]}), session ${connectTimes.start}–${connectTimes.end}. You'll be signed out of ${conn.displayName} automatically when the end time passes.`)
            setConnectTimes(defaultInputs())
            await load()
          } catch (err) {
            setError((err as Error).message)
          } finally {
            setConnecting(false)
          }
        }}>
          <label>Parent share code
            <input value={parentCode} onChange={(e) => setParentCode(e.target.value)} placeholder="e.g. K7Q2MXPA" autoCapitalize="characters" autoComplete="off" maxLength={12} />
          </label>
          <SessionTimeFields idPrefix="connect" start={connectTimes.start} end={connectTimes.end} onStart={(v) => setConnectTimes((t) => ({ ...t, start: v }))} onEnd={(v) => setConnectTimes((t) => ({ ...t, end: v }))} />
          <button className="btn" type="submit" disabled={connecting || parentCode.replace(/[\s-]/g, '').length < 8}>
            {connecting ? 'Connecting…' : 'Connect'}
          </button>
        </form>
      </section>

      <div className="card row roles-filters">
        <label className="row" style={{ flexDirection: 'row' }}>Class
          <select value={room} onChange={(e) => setRoom(e.target.value)}>
            <option value="all">All my students ({roster.length})</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            {hasParentCodeStudents && <option value={PARENT_CODE_ROOM_ID}>Connected via parent code</option>}
          </select>
        </label>
        <label className="row" style={{ flexDirection: 'row' }}><span className="sr-only">Find a student</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a student" />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>No students yet. Students appear here once their parent adds them to one of your classes with consent or shares a parent code with you.</p></div>
      ) : (
        <ul className="roles-roster" aria-label="Students">
          {shown.map((s) => {
            const w = work[studentKey(s)]
            const thisWeek = w?.homework[0]
            const review = w?.reviews[0]
            const todayStaff = (w?.dailyLogs ?? []).filter((l) => l.workDate === today)
            return (
              <li key={`${s.classroomId ?? 'direct'}-${studentKey(s)}`}>
                <button type="button" className="roles-student" onClick={() => { params.set('student', studentKey(s)); setParams(params) }} aria-label={`Open ${s.displayName}'s work`}>
                  <span className="roles-avatar" aria-hidden="true">{initials(s.displayName)}</span>
                  <span className="roles-student-main">
                    <strong>{s.displayName}</strong>
                    <span className="muted">{s.classroomName ?? 'Class'}</span>
                  </span>
                  <span className="roles-mini">
                    <span title="Letters traced">✍️ {w?.tracing.letters ?? 0}</span>
                    <span title="Words traced">🔤 {w?.tracing.words ?? 0}</span>
                    <span title="Homework cards this week">📝 {thisWeek ? `${thisWeek.done}${thisWeek.total ? `/${thisWeek.total}` : ''}` : '0'}</span>
                    <span title="Confusion flags" className={w?.confusion.total ? 'flagged' : ''}>🚩 {w?.confusion.total ?? 0}</span>
                  </span>
                  {todayStaff.length > 0 && (
                    <span className="roles-student-today">
                      🤝 Today: {[...todayStaff].sort((a, b) => a.sessionStartAt - b.sessionStartAt).map((l) => `${l.staffDisplayName} (${STAFF_ROLE_SHORT_LABEL[l.staffRole]}) ${sessionTimeRange(l)}${sessionStatus(l, now) === 'active' ? ' · Active now' : sessionStatus(l, now) === 'signed-out' ? ' · Signed out' : ''}`).join(' · ')}
                    </span>
                  )}
                  <span className="roles-student-foot">
                    {review ? <span className={`roles-status ${review.status}`}>{REVIEW_LABEL[review.status]}</span> : <span className="roles-status none">Not reviewed</span>}
                    <span className="muted">Active {when(w?.lastActive)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {me.isAdmin && <AdminStaffPanel backend={backend} rooms={rooms} />}
    </div>
  )
}

function StudentDetail({ backend, student, onBack }: { backend: RolesBackend; student: StudentRef; onBack: () => void }) {
  const [work, setWork] = useState<StudentWork | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [linkCodes, setLinkCodes] = useState<StudentLinkCode[]>([])
  const [linked, setLinked] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      await backend.applyBiiDailyCutoff().catch(() => 0)
      const [w, inv, n, codes] = await Promise.all([backend.studentWork(student), backend.listInvites(student), backend.linkedParentCount(student), backend.listStudentLinkCodes(student).catch(() => [] as StudentLinkCode[])])
      setWork(w); setInvites(inv); setLinked(n); setLinkCodes(codes)
    } catch (e) { setError((e as Error).message) }
  }, [backend, student])

  useEffect(() => { load() }, [load])

  const review = async (s: ReviewStatus) => {
    try { await backend.markReviewed(student, s); setNotice(`Marked “${REVIEW_LABEL[s]}”.`); load() } catch (e) { setError((e as Error).message) }
  }
  const [now] = useState(() => Date.now())
  const active = invites.filter((i) => !i.redeemedAt && i.expiresAt > now)

  return (
    <div className="stack roles-page">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <button type="button" className="btn small secondary" onClick={onBack}>← All students</button>
          <span className="roles-avatar big" aria-hidden="true">{initials(student.displayName)}</span>
          <div>
            <h1 style={{ margin: 0 }}>{student.displayName}</h1>
            <p className="muted" style={{ margin: 0 }}>{student.classroomName ?? 'Class'} · read-only view of this child's work</p>
          </div>
        </div>
      </div>
      {error && <p role="alert" className="roles-error">{error}</p>}
      {notice && <p role="status" className="roles-ok">{notice}</p>}

      <SessionPanel backend={backend} student={student} logs={work?.dailyLogs ?? []} onChanged={load} onError={setError} onNotice={setNotice} />

      <section className="card stack" aria-labelledby="link-codes-h">
        <h3 id="link-codes-h" style={{ margin: 0 }}>Student link codes</h3>
        <p style={{ margin: 0 }}>Copy {student.displayName}'s active link code to share with the parent or with whichever BII is working with {student.displayName} today. Codes created by the teacher or the parent both appear here.</p>
        {linkCodes.length === 0 ? <p className="muted" style={{ margin: 0 }}>No active link code yet. Create a parent link code below, or ask the parent to generate a share code.</p> : (
          <ul className="roles-codes" aria-label={`${student.displayName} active link codes`}>
            {linkCodes.map((c) => (
              <li key={c.code} className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
                <code className="join-code">{c.code}</code>
                <span className="muted">{c.source === 'parent' ? 'Parent share code' : 'Teacher link code'} · expires {when(c.expiresAt)}</span>
                <button type="button" className="btn small secondary" onClick={async () => {
                  try { await navigator.clipboard.writeText(c.code); setNotice(`Copied ${student.displayName}'s code ${c.code}.`) } catch { setNotice(`Copy this code: ${c.code}`) }
                }}>Copy code</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="card row roles-review-bar" role="group" aria-label="Mark this week">
        <strong>Mark this week:</strong>
        {(['great-week', 'on-track', 'needs-practice'] as ReviewStatus[]).map((s) => (
          <button key={s} type="button" className={`btn small secondary roles-review-${s}`} onClick={() => review(s)}>{REVIEW_LABEL[s]}</button>
        ))}
      </div>

      {work ? <StudentWorkView work={work} childName={student.displayName} /> : <p>Loading {student.displayName}'s work…</p>}

      <section className="card stack" aria-labelledby="p-access">
        <h3 id="p-access" style={{ margin: 0 }}>👪 Parent access</h3>
        <p style={{ margin: 0 }}>Give a parent or guardian a one-time link code. They sign in, open <em>My child's progress</em> and type it in. They'll see only {student.displayName}'s work, read-only. Codes last {INVITE_DAYS} days and work once.</p>
        <p className="muted" style={{ margin: 0 }}>Linked grown-ups: {linked}</p>
        <div className="row">
          <button type="button" className="btn small" onClick={async () => { try { const i = await backend.createInvite(student); setNotice(`New link code for ${student.displayName}: ${i.code}`); load() } catch (e) { setError((e as Error).message) } }}>Create a parent link code</button>
        </div>
        {active.length > 0 && (
          <ul className="roles-codes">{active.map((i) => <li key={i.code}><code className="join-code">{i.code}</code> <span className="muted">expires {when(i.expiresAt)}</span></li>)}</ul>
        )}
        {active[0] && (
          <EmailCodeForm
            idPrefix="parent-link"
            label="Parent email"
            build={(to) => parentLinkCodeEmail({ to, childName: student.displayName, code: active[0].code })}
            onSent={(how, to) => setNotice(how === 'smtp' ? `Link code emailed to ${to}.` : `Ready-to-send email opened for ${to}.`)}
          />
        )}
      </section>
    </div>
  )
}

function SessionPanel({ backend, student, logs, onChanged, onError, onNotice }: {
  backend: RolesBackend; student: StudentRef; logs: DailyWorkLog[]; onChanged: () => Promise<void> | void
  onError: (m: string) => void; onNotice: (m: string) => void
}) {
  const { parent } = useSession()
  const now = useNow()
  const [times, setTimes] = useState(defaultInputs)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = logs.filter((l) => !!parent && l.staffUserId === parent.id)
  const current = mine.find((l) => sessionStatus(l, now) !== 'signed-out') ?? null
  const activeBiis = logs.filter((l) => l.staffRole === 'bii' && sessionStatus(l, now) === 'active' && l.staffUserId !== parent?.id)
  const viaParentCode = student.classroomId === PARENT_CODE_ROOM_ID
  const iAmBii = current?.staffRole === 'bii'

  const start = async (e: React.FormEvent) => {
    e.preventDefault(); onError(''); onNotice('')
    const t = timesFrom(times.start, times.end)
    const bad = sessionTimesError(t)
    if (bad) { onError(bad); return }
    setBusy(true)
    try {
      const log = await backend.recordDailyWorkLog(student, todayDateKey(), t)
      onNotice(`Started a session with ${student.displayName}, ${sessionTimeRange(log)} (${log.staffDisplayName} · ${STAFF_ROLE_SHORT_LABEL[log.staffRole]}).`)
      setTimes(defaultInputs())
      await onChanged()
    } catch (err) { onError((err as Error).message) } finally { setBusy(false) }
  }
  const end = async (handoff: boolean) => {
    if (!current) return
    onError(''); onNotice('')
    setBusy(true)
    try {
      const log = await backend.endDailyWorkSession(current.id, handoff ? (note.trim() || 'Hand-off') : undefined)
      onNotice(handoff ? `Signed out of ${student.displayName} and handed off.` : `Ended your session with ${student.displayName} at ${sessionTimeRange(log).split(' – ')[1]}.`)
      setNote('')
      await onChanged()
    } catch (err) { onError((err as Error).message) } finally { setBusy(false) }
  }

  const remoteBii = activeBiis.length > 0 && (
    <div className="stack" style={{ gap: '.4rem' }}>
      {activeBiis.map((b) => (
        <div key={b.id} className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span>BII <strong>{b.staffDisplayName}</strong> is active with {student.displayName} · {sessionTimeRange(b)}</span>
          <button type="button" className="btn small" disabled={busy} onClick={async () => {
            onError(''); onNotice(''); setBusy(true)
            try {
              await backend.signOutBiiSession(b.id, 'Signed out by the teacher')
              onNotice(`Signed out BII ${b.staffDisplayName} from ${student.displayName}.`)
              await onChanged()
            } catch (err) { onError((err as Error).message) } finally { setBusy(false) }
          }}>Sign out BII</button>
        </div>
      ))}
    </div>
  )

  if (current) return (
    <section className="card stack roles-checkin-bar" aria-labelledby="sess-h">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span id="sess-h">🤝 Working with <strong>{student.displayName}</strong> · {sessionTimeRange(current)} · <span className={`roles-session-status ${sessionStatus(current, now)}`}>{sessionStatus(current, now) === 'upcoming' ? 'Upcoming' : 'Active now'}</span></span>
        <button type="button" className="btn small secondary" disabled={busy} onClick={() => end(false)}>{iAmBii ? 'Sign out' : 'End session now'}</button>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label>Hand-off note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. Emergency handoff" />
        </label>
        <button type="button" className="btn small" disabled={busy} onClick={() => end(true)}>Sign out / Hand off</button>
      </div>
      <p className="muted" style={{ margin: 0 }}>{iAmBii ? `Sign out at the end of the day. If you forget, Bloom signs only this BII session out after the after-school cutoff.` : `You're signed out of ${student.displayName} automatically when the end time passes.`}</p>
      {remoteBii}
    </section>
  )

  return (
    <section className="card stack" aria-labelledby="sess-h">
      <h3 id="sess-h" style={{ margin: 0 }}>🤝 Start a session with {student.displayName}</h3>
      {viaParentCode
        ? <p style={{ margin: 0 }}>Your session with {student.displayName} has ended. To work with {student.displayName} again, enter the parent's share code under <strong>Connect to a student with a parent code</strong>.</p>
        : (
          <form className="row" style={{ flexWrap: 'wrap' }} onSubmit={start}>
            <SessionTimeFields idPrefix="start" start={times.start} end={times.end} onStart={(v) => setTimes((t) => ({ ...t, start: v }))} onEnd={(v) => setTimes((t) => ({ ...t, end: v }))} />
            <button className="btn small" type="submit" disabled={busy}>{busy ? 'Starting…' : `Start session`}</button>
          </form>
        )}
      {remoteBii}
    </section>
  )
}

function AdminStaffPanel({ backend, rooms }: { backend: RolesBackend; rooms: { id: string; name: string }[] }) {
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<StaffRole>('teacher')
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState('')
  const load = useCallback(async () => { try { setStaff(await backend.listStaff()) } catch (e) { setError((e as Error).message) } }, [backend])
  useEffect(() => { load() }, [load])
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? 'a class'

  return (
    <section className="card stack" aria-labelledby="admin-staff">
      <h2 id="admin-staff" style={{ margin: 0 }}>Staff accounts <span className="badge">Bloom admins</span></h2>
      <p className="muted" style={{ margin: 0 }}>Staff see consented students in their classes: every class, or the classes you pick plus any they teach. The person must have signed in once with that email.</p>
      {error && <p role="alert" className="roles-error">{error}</p>}
      {staff.length > 0 && (
        <table className="roles-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Classes</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{staff.map((s) => (
            <tr key={s.userId}>
              <td>{s.displayName || '—'}</td><td>{s.email ?? '—'}</td><td>{STAFF_ROLE_LABEL[s.role]}</td>
              <td>{s.allClasses ? 'All classes' : s.classroomIds.map(roomName).join(', ') || 'Only classes they teach'}</td>
              <td><button type="button" className="btn small secondary" onClick={async () => { if (confirm(`Remove ${s.displayName || s.email} as staff?`)) { try { await backend.removeStaff(s.userId); load() } catch (e) { setError((e as Error).message) } } }}>Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setError('')
        try { await backend.addStaff({ email, displayName: name, role, allClasses: all, classroomIds: picked }); setEmail(''); setName(''); setPicked([]); setAll(false); load() } catch (err) { setError((err as Error).message) }
      }}>
        <div className="row">
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="teacher@school.org" /></label>
          <label>Name shown to parents<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ms. Rivera" /></label>
          <label>Role
            <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
              {(Object.keys(STAFF_ROLE_LABEL) as StaffRole[]).map((r) => <option key={r} value={r}>{STAFF_ROLE_LABEL[r]}</option>)}
            </select>
          </label>
        </div>
        <fieldset className="row roles-scope">
          <legend>Classes</legend>
          <label className="row" style={{ flexDirection: 'row' }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> All classes</label>
          {!all && rooms.map((r) => (
            <label key={r.id} className="row" style={{ flexDirection: 'row' }}>
              <input type="checkbox" checked={picked.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} /> {r.name}
            </label>
          ))}
        </fieldset>
        <div><button className="btn small" type="submit">Add staff member</button></div>
      </form>
    </section>
  )
}
