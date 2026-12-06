import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KidIcon } from '../components/KidIcon'
import { Pictogram, PICTOGRAM_LABELS } from '../components/Pictogram'
import { StudentPhoto } from '../components/classroom/StudentPhoto'
import { DemoSession } from '../components/classroom/DemoSession'
import { classroom as defaultBackend } from '../lib/cloud/cloud'
import type { ClassroomBackend } from '../lib/classroom/backend'
import { checkPicture, selectStudent, type Pick } from '../lib/classroom/roster'
import type { RosterStudent } from '../lib/classroom/types'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { applyHomeDefault } from '../lib/i18n/langPrefs'
import { sayLine } from '../lib/i18n/say'
import { dayPart } from '../lib/profile/children'
import { resolveKidSignIn, type KidSignInTarget } from '../lib/profile/kidSignIn'
import type { ChildProfile } from '../lib/profile/types'
import { useT } from '../lib/i18n/ui'
import { AslNotice } from '../components/AslNotice'

type View = { kind: 'loading' } | KidSignInTarget | Pick

function KidPhoto({ child }: { child: ChildProfile }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!child.photo) return
    const u = URL.createObjectURL(child.photo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [child.photo])
  return url
    ? <img src={url} alt="" width={140} height={140} style={{ borderRadius: '50%', objectFit: 'cover' }} />
    : <span className="avatar avatar-lg" aria-hidden="true">{child.name.slice(0, 1).toUpperCase()}</span>
}

/** Kid sign-in: family profile picker, or classroom photo card plus secret picture. Never asks for email. */
export function KidsSignIn({ backend = defaultBackend }: { backend?: ClassroomBackend }) {
  const t = useT()
  const navigate = useNavigate()
  const { setChild } = useCurrentChild()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [tries, setTries] = useState(0)
  const [msg, setMsg] = useState('')

  const load = useCallback(() => {
    resolveKidSignIn({
      loadRoster: backend.mode === 'demo' ? undefined : (id) => backend.roster(id),
    }).then(setView)
  }, [backend])
  useEffect(() => { load() }, [load])

  const backToRoster = useCallback(() => {
    setTries(0)
    setMsg('')
    load()
  }, [load])

  const pickFamily = (c: ChildProfile) => {
    setChild(c)
    try { localStorage.setItem('bloom:childId', c.id) } catch { /* private mode */ }
    applyHomeDefault(c.homeLanguages)
    sayLine((s) => s.greeting(dayPart(), c.name))
    navigate('/board')
  }

  if (view.kind === 'loading') return <p>Finding kids on this device…</p>

  if (view.kind === 'empty') {
    return (
      <div className="card stack kids-signin kids-signin-empty" style={{ maxWidth: 640, textAlign: 'center', alignItems: 'center' }}>
        <KidIcon size={120} />
        <h1>No kids on this device yet</h1>
        <p>Ask a grown-up to sign in first and add you. Then you can come back here and tap your picture. You never need an email.</p>
        <Link className="btn" to="/login?grownup=1">Grown-up sign in</Link>
      </div>
    )
  }

  if (view.kind === 'session') {
    return <div className="bigscreen"><DemoSession student={view.student} backend={backend} onDone={backToRoster} /></div>
  }

  if (view.kind === 'picture-check') {
    const s = view.student
    return (
      <div className="bigscreen stack kids-signin" style={{ alignItems: 'center' }}>
        <StudentPhoto student={s} backend={backend} size="clamp(100px, 16vw, 200px)" />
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
        <button type="button" className="btn secondary" onClick={backToRoster}>Back to everyone</button>
      </div>
    )
  }

  if (view.kind === 'classroom') {
    const tap = (s: RosterStudent) => { setMsg(''); setTries(0); setView(selectStudent(s)) }
    return (
      <div className="bigscreen stack kids-signin">
        <h1 className="bigscreen-title">{t("Who's here?")}</h1>
        <p className="muted" style={{ margin: 0 }}>{t("Tap your picture. You don't need an email.")}</p>
      <AslNotice />
        <div className="roster-grid" role="list" aria-label="Kids on this device">
          {view.roster.map((s) => (
            <div role="listitem" key={s.childId}>
              <button type="button" className="roster-card" onClick={() => tap(s)} aria-label={s.displayName}>
                <StudentPhoto student={s} backend={backend} size="clamp(110px, 16vw, 240px)" />
                <span className="roster-name">{s.displayName}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="stack kids-signin">
      <h1>{t("Who's here?")}</h1>
      <p className="muted" style={{ margin: 0 }}>{t("Tap your picture. You don't need an email.")}</p>
      <AslNotice />
      <div className="grid kids-signin-grid" role="list" aria-label="Kids on this device">
        {view.children.map((c) => (
          <div key={c.id} role="listitem">
            <button type="button" className="choice-btn" onClick={() => pickFamily(c)} aria-label={`I'm ${c.name}`}>
              <KidPhoto child={c} />
              <span className="choice-label">{c.name}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
