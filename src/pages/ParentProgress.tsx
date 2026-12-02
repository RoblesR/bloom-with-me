import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { roles as defaultBackend } from '../lib/cloud/cloud'
import type { RolesBackend } from '../lib/roles/backend'
import { studentKey } from '../lib/roles/work'
import type { ParentLink, StudentWork } from '../lib/roles/types'
import { StudentWorkView } from '../components/roles/StudentWorkView'
import { useSession } from '../lib/auth/Session'
import './roles.css'

/** Parent or guardian view: link a child with a code from staff, then see only that child's work, read-only. */
export function ParentProgress({ backend = defaultBackend }: { backend?: RolesBackend }) {
  const { parent } = useSession()
  const [links, setLinks] = useState<ParentLink[] | null>(null)
  const [sel, setSel] = useState<string>('')
  const [work, setWork] = useState<StudentWork | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try { const l = await backend.myLinks(); setLinks(l); setSel((cur) => (l.some((x) => studentKey(x) === cur) ? cur : l[0] ? studentKey(l[0]) : '')) } catch (e) { setError((e as Error).message) }
  }, [backend])
  useEffect(() => { load() }, [load, parent?.id])
  const child = links?.find((l) => studentKey(l) === sel) ?? null
  useEffect(() => {
    setWork(null)
    if (child) backend.studentWork(child).then(setWork).catch((e) => setError((e as Error).message))
  }, [backend, child])

  return (
    <div className="stack roles-page">
      <h1 style={{ margin: 0 }}>My child's progress</h1>
      <p className="muted" style={{ margin: 0 }}>A read-only view of what your child practiced with Bloom: tracing, homework, phrases that may not have landed, and notes from staff.</p>
      {backend.mode === 'demo' && <p className="notice">Demo mode: link codes and progress stay on this device.</p>}
      {error && <p role="alert" className="roles-error">{error}</p>}
      {notice && <p role="status" className="roles-ok">{notice}</p>}

      {links && links.length > 0 && (
        <div className="row roles-tabs" role="tablist" aria-label="Your children">
          {links.map((l) => (
            <button key={studentKey(l)} type="button" role="tab" aria-selected={studentKey(l) === sel} className={`btn small ${studentKey(l) === sel ? '' : 'secondary'}`} onClick={() => setSel(studentKey(l))}>{l.displayName}</button>
          ))}
        </div>
      )}

      {child && (work ? <StudentWorkView work={work} /> : <p>Loading {child.displayName}'s progress…</p>)}

      <section className="card stack" aria-labelledby="link-h" style={{ maxWidth: 720 }}>
        <h2 id="link-h" style={{ margin: 0 }}>{links?.length ? 'Link another child' : 'Link your child'}</h2>
        <p style={{ margin: 0 }}>Your child's teacher or Bloom staff can give you an 8-character link code.</p>
        <form className="row" onSubmit={async (e) => {
          e.preventDefault(); setError(''); setNotice('')
          try { const l = await backend.redeemInvite(code); setCode(''); setNotice(`You're linked to ${l.displayName}.`); await load(); setSel(studentKey(l)) } catch (err) { setError((err as Error).message) }
        }}>
          <label>Link code<input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. K7Q2MXPA" autoCapitalize="characters" autoComplete="off" maxLength={12} /></label>
          <button className="btn" type="submit" disabled={code.replace(/[\s-]/g, '').length < 8}>Link</button>
        </form>
        {child && <div><button type="button" className="btn small secondary" onClick={async () => { if (confirm(`Stop seeing ${child.displayName}'s progress on this account?`)) { await backend.unlink(child); load() } }}>Unlink {child.displayName}</button></div>}
        <p className="muted" style={{ margin: 0 }}>Managing your own children's profiles at home? That's on <Link to="/profiles">Children</Link>.</p>
      </section>
    </div>
  )
}
