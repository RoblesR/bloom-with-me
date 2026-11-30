import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { addChild, greeting, listChildren, removeChild } from '../lib/profile/children'
import type { ChildProfile, ChildSex } from '../lib/profile/types'
import { Pictogram } from '../components/Pictogram'
import { restroomPictogram } from '../lib/board/concepts'
import { speak } from '../lib/board/speech'
import { ClassroomJoin } from '../components/classroom/ClassroomJoin'
import { cloudConfigured } from '../lib/cloud/cloud'

function ChildPhoto({ child }: { child: ChildProfile }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!child.photo) return
    const u = URL.createObjectURL(child.photo); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [child.photo])
  return url
    ? <img src={url} alt="" width={120} height={120} style={{ borderRadius: '50%', objectFit: 'cover' }} />
    : <span className="avatar" aria-hidden="true">{child.name.slice(0, 1).toUpperCase()}</span>
}

export function Profiles() {
  const { parent } = useSession()
  const { child: current, setChild } = useCurrentChild()
  const navigate = useNavigate()
  const [children, setChildren] = useState<ChildProfile[]>([])
  const [name, setName] = useState('')
  const [sex, setSex] = useState<ChildSex>('unspecified')
  const [photo, setPhoto] = useState<File | null>(null)
  const [editing, setEditing] = useState(false)

  const refresh = useCallback(async () => { if (parent) setChildren(await listChildren(parent.id)) }, [parent])
  useEffect(() => { refresh() }, [refresh])

  if (!parent) return <div className="card stack"><h1>Who's here?</h1><p>A grown-up needs to sign in first.</p><Link className="btn" to="/login">Sign in</Link></div>

  const pick = (c: ChildProfile) => {
    setChild(c)
    localStorage.setItem('bloom:childId', c.id)
    speak(greeting(c.name))
    navigate('/board')
  }

  return (
    <div className="stack">
      <h1>Who's here?</h1>
      <div className="grid">
        {children.map((c) => (
          <div key={c.id} className="stack" style={{ gap: '.3rem' }}>
            <button type="button" className="choice-btn" onClick={() => pick(c)} aria-pressed={current?.id === c.id} aria-label={`I'm ${c.name}`}>
              <ChildPhoto child={c} />
              <span className="choice-label">{c.name}</span>
            </button>
            {editing && <button className="btn small secondary" onClick={async () => { await removeChild(parent.id, c.id); refresh() }}>Remove {c.name}</button>}
          </div>
        ))}
      </div>
      <button className="btn secondary" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Add or edit children'}</button>
      {editing && (
        <form className="card stack" onSubmit={async (e) => {
          e.preventDefault()
          await addChild(parent.id, { name, sex, photo: photo ?? undefined })
          setName(''); setSex('unspecified'); setPhoto(null); refresh()
        }}>
          <h2>Add a child</h2>
          <label>First name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <fieldset className="stack" style={{ border: 'none', padding: 0 }}>
            <legend style={{ fontWeight: 700 }}>Restroom sign to show</legend>
            <p className="muted" style={{ margin: 0 }}>This picks the restroom picture so it matches the door your child will use. Learning that sign helps them go on their own.</p>
            <div className="row">
              {(['boy', 'girl', 'unspecified'] as ChildSex[]).map((s) => (
                <label key={s} className="choice-btn" style={{ cursor: 'pointer', borderColor: sex === s ? 'var(--forest)' : undefined }}>
                  <input type="radio" name="sex" value={s} checked={sex === s} onChange={() => setSex(s)} className="sr-only" />
                  <Pictogram id={restroomPictogram(s)} size={80} label="" />
                  <span>{s === 'boy' ? 'Boy' : s === 'girl' ? 'Girl' : 'Not set (show both)'}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>Photo (optional, {cloudConfigured ? 'private to your family account' : 'stays on this device'})<input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></label>
          <button className="btn" type="submit">Add child</button>
        </form>
      )}
      <ClassroomJoin kids={children} />
    </div>
  )
}
