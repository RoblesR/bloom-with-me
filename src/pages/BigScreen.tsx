import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { TopBarTools } from '../components/TopBar'
import { Pictogram, PICTOGRAM_LABELS } from '../components/Pictogram'
import { StudentPhoto } from '../components/classroom/StudentPhoto'
import { DemoSession } from '../components/classroom/DemoSession'
import { classroom as defaultBackend } from '../lib/cloud/cloud'
import type { ClassroomBackend } from '../lib/classroom/backend'
import { checkPicture, selectStudent, visibleRoster, type Pick } from '../lib/classroom/roster'
import { DEFAULT_IDLE_MS } from '../lib/classroom/inactivity'
import { useInactivity } from '../lib/classroom/useInactivity'
import type { RosterStudent } from '../lib/classroom/types'
import { sayLine } from '../lib/i18n/say'
import { rememberClassroom } from '../lib/classroom/lastClassroom'

type View = { kind: 'roster' } | Pick

/**
 * Big-screen classroom mode for 55–86" touch displays. Children find themselves by tapping their
 * own photo card (optionally confirming with their favorite picture). No cameras, no face recognition.
 */
export function BigScreen({ backend = defaultBackend, idleMs = DEFAULT_IDLE_MS, classroomId }: { backend?: ClassroomBackend; idleMs?: number; classroomId?: string }) {
  const params = useParams()
  const id = classroomId ?? params.classroomId ?? ''
  const [roster, setRoster] = useState<RosterStudent[] | null>(null)
  const [view, setView] = useState<View>({ kind: 'roster' })
  const [called, setCalled] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => backend.roster(id).then((r) => setRoster(visibleRoster(r))).catch((e: Error) => setError(e.message)), [backend, id])
  useEffect(() => { if (id) rememberClassroom(id) }, [id])
  useEffect(() => { load() }, [load])

  const backToRoster = useCallback(() => { setView({ kind: 'roster' }); setCalled(null); setTries(0); setMsg(''); load() }, [load])
  useInactivity(idleMs, backToRoster, view.kind !== 'roster' || called !== null)

  const tap = (s: RosterStudent) => { setMsg(''); setTries(0); setCalled(null); setView(selectStudent(s)) }
  const callUp = (s: RosterStudent) => { setCalled(s.childId); sayLine((t) => t.callUp(s.displayName)) }
  const callRandom = () => {
    if (!roster?.length) return
    callUp(roster[Math.floor(Math.random() * roster.length)])
  }

  if (error) return <div className="card stack"><h1>Classroom</h1><p role="alert">{error}</p><Link className="btn" to="/classroom">Back to dashboard</Link></div>
  if (!roster) return <p>Loading the class…</p>

  if (view.kind === 'session') return <div className="bigscreen"><DemoSession student={view.student} backend={backend} onDone={backToRoster} /></div>

  if (view.kind === 'picture-check') {
    const s = view.student
    return (
      <div className="bigscreen stack" style={{ alignItems: 'center' }}>
        <TopBarTools><button type="button" className="btn big secondary" onClick={backToRoster}>Back to everyone</button></TopBarTools>
        <StudentPhoto student={s} backend={backend} size="clamp(100px, 10vw, 200px)" />
        <h1>Hi {s.displayName}! Which picture is yours?</h1>
        <div className="picture-choices" role="group" aria-label="Pick your favorite picture">
          {view.choices.map((p) => (
            <button key={p} type="button" className="picture-choice" aria-label={PICTOGRAM_LABELS[p]} onClick={() => {
              if (checkPicture(s, p)) { sayLine((t) => t.hi(s.displayName)); setView({ kind: 'session', student: s }) }
              else if (tries >= 1) { setMsg("Let's ask your teacher for help."); sayLine((t) => t.askTeacher); setTimeout(backToRoster, 2500) }
              else { setTries((t) => t + 1); setMsg("Hmm, let's try again!"); sayLine((t) => t.tryAgain, 'active') }
            }}>
              <Pictogram id={p} size={140} label="" />
              <span>{PICTOGRAM_LABELS[p]}</span>
            </button>
          ))}
        </div>
        {msg && <p className="bigscreen-msg" role="status" aria-live="assertive">{msg}</p>}
      </div>
    )
  }

  return (
    <div className="bigscreen stack">
      <TopBarTools>
        <label className="row" style={{ flexDirection: 'row' }}>
          <span>Call up</span>
          <select value="" onChange={(e) => { const s = roster.find((x) => x.childId === e.target.value); if (s) callUp(s) }} aria-label="Call up a student">
            <option value="">Choose a student…</option>
            {roster.map((s) => <option key={s.childId} value={s.childId}>{s.displayName}</option>)}
          </select>
        </label>
        <button type="button" className="btn big secondary" onClick={callRandom} disabled={!roster.length}>🎲 Surprise pick</button>
        {called && <button type="button" className="btn big secondary" onClick={() => setCalled(null)}>Clear call</button>}
        <span className="toolbar-gap" />
        <button type="button" className="btn big secondary" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>Full screen</button>
        <Link className="btn big secondary" to="/classroom">Teacher dashboard</Link>
      </TopBarTools>
      <h1 className="bigscreen-title">Who's showing what they learned?</h1>
      {backend.mode === 'demo' && <p className="notice">Demo mode: this classroom lives on this device only.</p>}
      {roster.length === 0 && <p className="notice">No students yet. Parents add their child with the class join code (and give consent) from their Children page.</p>}
      <div className="roster-grid" role="list" aria-label="Class roster">
        {roster.map((s) => (
          <div role="listitem" key={s.childId}>
            <button type="button" className={`roster-card ${called === s.childId ? 'called' : ''}`} onClick={() => tap(s)} aria-label={`${s.displayName}${called === s.childId ? ', called up' : ''}`}>
              <StudentPhoto student={s} backend={backend} size="clamp(110px, 11vw, 240px)" />
              <span className="roster-name">{s.displayName}</span>
              {called === s.childId && <span className="called-tag" aria-hidden="true">Your turn!</span>}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
