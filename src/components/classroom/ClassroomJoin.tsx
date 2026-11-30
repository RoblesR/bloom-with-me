import { useCallback, useEffect, useState } from 'react'
import { Pictogram, PICTOGRAM_LABELS } from '../Pictogram'
import { classroom as defaultBackend } from '../../lib/cloud/cloud'
import type { ClassroomBackend } from '../../lib/classroom/backend'
import { PICTURE_OPTIONS } from '../../lib/classroom/roster'
import type { Membership } from '../../lib/classroom/types'
import type { ChildProfile } from '../../lib/profile/types'
import type { PictogramId } from '../../lib/board/concepts'

/** Parent side: add a child to a teacher's classroom with explicit consent, or withdraw it. */
export function ClassroomJoin({ kids, backend = defaultBackend }: { kids: ChildProfile[]; backend?: ClassroomBackend }) {
  const [code, setCode] = useState('')
  const [childId, setChildId] = useState('')
  const [pic, setPic] = useState<PictogramId | ''>('')
  const [sharePhoto, setSharePhoto] = useState(true)
  const [consent, setConsent] = useState(false)
  const [list, setList] = useState<Membership[]>([])
  const [msg, setMsg] = useState('')

  const refresh = useCallback(() => backend.memberships().then(setList).catch(() => setList([])), [backend])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { if (!childId && kids[0]) setChildId(kids[0].id) }, [kids, childId])

  const child = kids.find((k) => k.id === childId)
  return (
    <section className="card stack" aria-labelledby="classroom-h">
      <h2 id="classroom-h">Classroom</h2>
      <p>If your child's teacher uses Bloom With Me on the classroom screen, add your child with the teacher's join code.</p>
      {list.length > 0 && (
        <ul className="admin-list">
          {list.map((m) => (
            <li key={m.classroomId + m.childId}>
              <strong>{m.displayName}</strong> in {m.classroomName}: {m.parentConsent ? 'consent given' : 'consent withdrawn'}
              {m.parentConsent
                ? <button type="button" className="btn small secondary" onClick={async () => { await backend.setConsent(m.classroomId, m.childId, false); refresh() }}>Withdraw consent</button>
                : <button type="button" className="btn small secondary" onClick={async () => { await backend.setConsent(m.classroomId, m.childId, true); refresh() }}>Give consent again</button>}
              <button type="button" className="btn small secondary" onClick={async () => { await backend.leave(m.classroomId, m.childId); refresh() }}>Remove from class</button>
            </li>
          ))}
        </ul>
      )}
      {kids.length === 0 ? <p className="muted">Add a child above first.</p> : (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault(); setMsg('')
          if (!child) return
          try {
            await backend.join({ code, childId: child.id, displayName: child.name.split(/\s+/)[0], photo: sharePhoto ? child.photo ?? null : null, picturePassword: pic || null, consent })
            setMsg(`${child.name} was added to the class.`); setCode(''); setConsent(false); refresh()
          } catch (err) { setMsg((err as Error).message) }
        }}>
          <div className="row">
            <label>Class join code<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} required placeholder="e.g. K7Q2MX" /></label>
            <label>Child<select value={childId} onChange={(e) => setChildId(e.target.value)}>{kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
          </div>
          <fieldset className="stack" style={{ border: 0, padding: 0 }}>
            <legend><strong>Favorite picture (optional)</strong>: your child taps it to confirm "that's me" on the class screen.</legend>
            <div className="row" role="radiogroup" aria-label="Favorite picture">
              {PICTURE_OPTIONS.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={pic === p} className={`picture-choice small ${pic === p ? 'on' : ''}`} onClick={() => setPic(pic === p ? '' : p)} aria-label={PICTOGRAM_LABELS[p]}>
                  <Pictogram id={p} size={56} label="" />
                </button>
              ))}
            </div>
          </fieldset>
          <label className="row" style={{ flexDirection: 'row' }}><input type="checkbox" checked={sharePhoto} onChange={(e) => setSharePhoto(e.target.checked)} style={{ width: 28, minHeight: 28 }} /> Share {child?.name ?? 'my child'}'s profile photo with the teacher (otherwise their first initial is shown)</label>
          <label className="row consent" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 28, minHeight: 28 }} required />
            <span>I'm {child?.name ?? 'this child'}'s parent or guardian and I consent to sharing their <strong>first name</strong>{sharePhoto && <>, <strong>photo</strong></>}, favorite picture, tracing progress, and classroom turn log with this class's teacher. I can withdraw consent here at any time. No face recognition or camera ID is used.</span>
          </label>
          <button className="btn" type="submit" disabled={!consent || !code.trim()}>Add to class</button>
          {msg && <p role="status">{msg}</p>}
        </form>
      )}
    </section>
  )
}
