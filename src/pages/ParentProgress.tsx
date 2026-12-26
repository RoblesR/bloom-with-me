import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { roles as defaultBackend } from '../lib/cloud/cloud'
import type { RolesBackend } from '../lib/roles/backend'
import { INVITE_DAYS } from '../lib/roles/backend'
import { studentKey } from '../lib/roles/work'
import type { ParentLink, ParentShareCode, StudentRef, StudentWork } from '../lib/roles/types'
import { StudentWorkView } from '../components/roles/StudentWorkView'
import { useSession } from '../lib/auth/Session'
import { listChildren } from '../lib/profile/children'
import type { ChildProfile } from '../lib/profile/types'
import { uid } from '../lib/storage/store'
import { LearnedIndependentlyCard } from '../components/LearnedIndependentlyCard'
import { EmailCodeForm } from '../components/roles/EmailCodeForm'
import { parentShareCodeEmail } from '../lib/mail/bloomEmail'
import './roles.css'

const NEW_CHILD_VALUE = '__new__'

function buildShareMessage(sc: ParentShareCode): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bloom-with-me-blue.vercel.app'
  return `Hi! Here is ${sc.displayName}'s Bloom With Me share code: ${sc.code}\n\nSign in to your teacher or BII account on ${origin}/staff and enter this code under "Connect to a student with a parent code" to work with ${sc.displayName} today.`
}

/** Parent or guardian view: link a child with a code from staff, or generate a code to share with a teacher or BII. */
export function ParentProgress({ backend = defaultBackend }: { backend?: RolesBackend }) {
  const { parent } = useSession()
  const [links, setLinks] = useState<ParentLink[] | null>(null)
  const [localKids, setLocalKids] = useState<ChildProfile[]>([])
  const [shareCodes, setShareCodes] = useState<ParentShareCode[]>([])
  const [sel, setSel] = useState<string>('')
  const [work, setWork] = useState<StudentWork | null>(null)
  const [code, setCode] = useState('')
  const [pickChild, setPickChild] = useState<string>('')
  const [customChildName, setCustomChildName] = useState('')
  const [creatingCode, setCreatingCode] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const [l, codes, kids] = await Promise.all([
        backend.myLinks(),
        backend.listParentShareCodes(),
        parent ? listChildren(parent.id).catch(() => [] as ChildProfile[]) : Promise.resolve([] as ChildProfile[]),
      ])
      setLinks(l)
      setShareCodes(codes)
      setLocalKids(kids)
    } catch (e) { setError((e as Error).message) }
  }, [backend, parent])

  useEffect(() => { load() }, [load, parent?.id])

  const allChildren = useMemo<StudentRef[]>(() => {
    const map = new Map<string, StudentRef>()
    for (const l of links ?? []) map.set(studentKey(l), l)
    for (const sc of shareCodes) {
      const ref: StudentRef = { ownerId: sc.ownerId, childId: sc.childId, displayName: sc.displayName }
      if (!map.has(studentKey(ref))) map.set(studentKey(ref), ref)
    }
    if (parent) {
      for (const k of localKids) {
        const ref: StudentRef = { ownerId: parent.id, childId: k.id, displayName: k.name }
        if (!map.has(studentKey(ref))) map.set(studentKey(ref), ref)
      }
    }
    return [...map.values()]
  }, [links, shareCodes, localKids, parent])

  useEffect(() => {
    setSel((cur) => (allChildren.some((x) => studentKey(x) === cur) ? cur : allChildren[0] ? studentKey(allChildren[0]) : ''))
  }, [allChildren])

  useEffect(() => {
    setPickChild((cur) => {
      if (cur === NEW_CHILD_VALUE) return cur
      if (cur && allChildren.some((c) => studentKey(c) === cur)) return cur
      return allChildren[0] ? studentKey(allChildren[0]) : NEW_CHILD_VALUE
    })
  }, [allChildren])

  const child = allChildren.find((c) => studentKey(c) === sel) ?? null
  const isLinkedChild = !!child && !!(links?.some((l) => studentKey(l) === studentKey(child)))

  useEffect(() => {
    setWork(null)
    if (child) backend.studentWork(child).then(setWork).catch((e) => setError((e as Error).message))
  }, [backend, child])

  const now = Date.now()
  const activeShareCodes = shareCodes.filter((c) => !c.revokedAt && c.expiresAt > now)

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setNotice('')
    let target: Pick<StudentRef, 'ownerId' | 'childId' | 'displayName'> | null = null
    if (pickChild === NEW_CHILD_VALUE) {
      const trimmed = customChildName.trim()
      if (!trimmed) { setError("Enter your child's name first."); return }
      if (!parent) { setError('Sign in first.'); return }
      target = { ownerId: parent.id, childId: uid('child_'), displayName: trimmed }
    } else {
      const found = allChildren.find((c) => studentKey(c) === pickChild)
      if (!found) { setError('Choose a child first.'); return }
      target = found
    }
    setCreatingCode(true)
    try {
      const created = await backend.createParentShareCode(target)
      setCustomChildName('')
      setNotice(`Share code ${created.code} created for ${created.displayName}. Send it to their teacher or BII.`)
      await load()
      setSel(studentKey(created))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCreatingCode(false)
    }
  }

  const copyText = async (text: string, label: string) => {
    setError('')
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setNotice(label)
      } else {
        setNotice(`Copy this code: ${text}`)
      }
    } catch {
      setNotice(`Copy this code: ${text}`)
    }
  }

  const shareWithStaff = async (sc: ParentShareCode) => {
    setError('')
    const text = buildShareMessage(sc)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Bloom With Me code for ${sc.displayName}`, text })
        setNotice(`Shared ${sc.displayName}'s code (${sc.code}).`)
        return
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
    await copyText(text, `Message with code ${sc.code} copied — paste it into a text or email to your child's teacher or BII.`)
  }

  return (
    <div className="stack roles-page">
      <h1 style={{ margin: 0 }}>My child's progress</h1>
      <p className="muted" style={{ margin: 0 }}>See who worked with your child today, along with tracing, homework, phrases that may not have landed, and notes from staff.</p>
      {backend.mode === 'demo' && <p className="notice">Demo mode: link codes, share codes, and progress stay on this device.</p>}
      {error && <p role="alert" className="roles-error">{error}</p>}
      {notice && <p role="status" className="roles-ok">{notice}</p>}

      {allChildren.length > 0 && (
        <div className="row roles-tabs" role="tablist" aria-label="Your children">
          {allChildren.map((c) => (
            <button key={studentKey(c)} type="button" role="tab" aria-selected={studentKey(c) === sel} className={`btn small ${studentKey(c) === sel ? '' : 'secondary'}`} onClick={() => setSel(studentKey(c))}>{c.displayName}</button>
          ))}
        </div>
      )}

      {child && (work ? <StudentWorkView work={work} childName={child.displayName} /> : <p>Loading {child.displayName}'s progress…</p>)}

      {child && <LearnedIndependentlyCard key={studentKey(child)} childKey={studentKey(child)} childId={child.childId} childName={child.displayName} />}

      <div className="roles-parent-cards">
        <section className="card stack roles-share-card" aria-labelledby="share-code-h">
          <h2 id="share-code-h" style={{ margin: 0 }}>Teacher forgot to give you a code? Share a code with your child's teacher or BII</h2>
          <p style={{ margin: 0 }}>
            Generate an 8-character code for your child and send it to their teacher or BII. Both a teacher and one or more BIIs can use the same code under their own accounts so they can work with your child and log who worked together each day.
          </p>
          <form className="stack" onSubmit={handleGenerateCode}>
            <div className="row">
              {allChildren.length > 0 && (
                <label>Child
                  <select value={pickChild} onChange={(e) => setPickChild(e.target.value)}>
                    {allChildren.map((c) => <option key={studentKey(c)} value={studentKey(c)}>{c.displayName}</option>)}
                    <option value={NEW_CHILD_VALUE}>Another child (type name)…</option>
                  </select>
                </label>
              )}
              {pickChild === NEW_CHILD_VALUE && (
                <label>Child's name
                  <input value={customChildName} onChange={(e) => setCustomChildName(e.target.value)} placeholder="e.g. Jayden" maxLength={40} required />
                </label>
              )}
              <button className="btn" type="submit" disabled={creatingCode}>
                {creatingCode ? 'Generating…' : 'Generate share code'}
              </button>
            </div>
          </form>

          {activeShareCodes.length > 0 && (
            <div className="stack" style={{ gap: '.6rem' }}>
              <strong style={{ fontSize: '.95rem' }}>Active share codes ({INVITE_DAYS}-day multi-use)</strong>
              <ul className="roles-codes roles-share-list" aria-label="Active parent share codes">
                {activeShareCodes.map((sc) => {
                  const mailSubject = encodeURIComponent(`Bloom With Me share code for ${sc.displayName}`)
                  const mailBody = encodeURIComponent(buildShareMessage(sc))
                  return (
                    <li key={sc.code} className="roles-share-item">
                      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                        <div className="row" style={{ gap: '.6rem' }}>
                          <strong>{sc.displayName}</strong>
                          <code>{sc.code}</code>
                        </div>
                        <span className="muted" style={{ fontSize: '.85rem' }}>expires {new Date(sc.expiresAt).toLocaleDateString()}</span>
                      </div>
                      <div className="row roles-share-actions">
                        <button type="button" className="btn small secondary" onClick={() => copyText(sc.code, `Code ${sc.code} copied.`)}>Copy code</button>
                        <button type="button" className="btn small" onClick={() => shareWithStaff(sc)}>Send to teacher / BII</button>
                        <a className="btn small secondary" href={`mailto:?subject=${mailSubject}&body=${mailBody}`}>Email code</a>
                      </div>
                      <EmailCodeForm
                        idPrefix={`share-${sc.code}`}
                        label="Teacher email"
                        build={(to) => parentShareCodeEmail({ to, childName: sc.displayName, code: sc.code })}
                        onSent={(how, to) => setNotice(how === 'smtp' ? `Share code emailed to ${to}.` : `Ready-to-send email opened for ${to}.`)}
                      />
                      <div className="row roles-share-actions">
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={async () => {
                            setError(''); setNotice('')
                            try {
                              const fresh = await backend.createParentShareCode({ ownerId: sc.ownerId, childId: sc.childId, displayName: sc.displayName })
                              setNotice(`New share code ${fresh.code} created for ${fresh.displayName}.`)
                              await load()
                            } catch (err) { setError((err as Error).message) }
                          }}
                        >New code</button>
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={async () => {
                            setError(''); setNotice('')
                            try {
                              await backend.revokeParentShareCode(sc.code)
                              setNotice(`Share code ${sc.code} revoked.`)
                              await load()
                            } catch (err) { setError((err as Error).message) }
                          }}
                        >Revoke</button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>

        <section className="card stack" aria-labelledby="link-h">
          <h2 id="link-h" style={{ margin: 0 }}>{links?.length ? 'Link another child' : 'Link your child'}</h2>
          <p style={{ margin: 0 }}>Already have an 8-character link code from your child's teacher or Bloom staff? Enter it here.</p>
          <form className="row" onSubmit={async (e) => {
            e.preventDefault(); setError(''); setNotice('')
            try { const l = await backend.redeemInvite(code); setCode(''); setNotice(`You're linked to ${l.displayName}.`); await load(); setSel(studentKey(l)) } catch (err) { setError((err as Error).message) }
          }}>
            <label>Link code<input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. K7Q2MXPA" autoCapitalize="characters" autoComplete="off" maxLength={12} /></label>
            <button className="btn" type="submit" disabled={code.replace(/[\s-]/g, '').length < 8}>Link</button>
          </form>
          {child && isLinkedChild && <div><button type="button" className="btn small secondary" onClick={async () => { if (confirm(`Stop seeing ${child.displayName}'s progress on this account?`)) { await backend.unlink(child); load() } }}>Unlink {child.displayName}</button></div>}
          <p className="muted" style={{ margin: 0 }}>Managing your own children's profiles at home? That's on <Link to="/profiles">Children</Link>.</p>
        </section>
      </div>
    </div>
  )
}
