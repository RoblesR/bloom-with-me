import { useEffect, useState } from 'react'
import { deleteLocalClip, defaultSignSource, isPlayable, listLocalClips, MANIFEST, saveLocalClip, type StoredClip } from '../lib/sign/signSource'
import { normalizeGloss } from '../lib/sign/gloss'
import type { SignClip } from '../lib/sign/types'

/** Parent/admin page: upload a recorded clip for a gloss (stored on this device) and see coverage. */
export function SignLibrary() {
  const [local, setLocal] = useState<StoredClip[]>([])
  const [all, setAll] = useState<SignClip[]>([])
  const [gloss, setGloss] = useState('')
  const [signer, setSigner] = useState('')
  const [license, setLicense] = useState('Bloom talent release v1')
  const [verified, setVerified] = useState(false)
  const [consent, setConsent] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState('')

  const refresh = async () => {
    setLocal(await listLocalClips())
    setAll(await defaultSignSource().list())
  }
  useEffect(() => { refresh() }, [])

  const have = new Set(all.filter(isPlayable).map((c) => normalizeGloss(c.gloss)))
  const wanted = MANIFEST.wanted
  const covered = wanted.filter((g) => have.has(g)).length

  return (
    <div className="stack">
      <h1>Sign library</h1>
      <p>
        Every sign in Bloom With Me is a real person signing. Nothing here is generated or animated. A clip plays only
        once it has a license or release and a Deaf / native ASL reviewer has marked it verified. Record a Deaf or fluent signer
        (see <code>docs/SIGN_LIBRARY.md</code> for the recording spec), then upload one clip per sign.
      </p>
      <section className="card stack" aria-labelledby="up-h">
        <h2 id="up-h">Upload a clip</h2>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault()
          if (!file || !gloss.trim() || !signer.trim() || !consent) return
          await saveLocalClip({ gloss, blob: file, signer, license, source: 'Uploaded on this device', verified, kind: gloss.toUpperCase().startsWith('FS-') ? 'fingerspell' : 'word' })
          setMsg(`Saved ${normalizeGloss(gloss)}.`)
          setGloss(''); setFile(null); setVerified(false); setConsent(false)
          refresh()
        }}>
          <div className="row">
            <label>Sign (gloss), e.g. HUNGRY or FS-A
              <input value={gloss} onChange={(e) => setGloss(e.target.value)} list="wanted-glosses" required />
              <datalist id="wanted-glosses">{wanted.map((g) => <option key={g} value={g} />)}</datalist>
            </label>
            <label>Signer name<input value={signer} onChange={(e) => setSigner(e.target.value)} required /></label>
            <label>License / release<input value={license} onChange={(e) => setLicense(e.target.value)} required /></label>
          </div>
          <label>Video file (one sign per clip, 30fps, plain background)
            <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'center' }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required style={{ width: 28, minHeight: 28 }} />
            The signer signed a video release allowing Bloom to use this clip.
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'center' }}>
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
            A Deaf / native ASL reviewer checked this clip.
          </label>
          <button className="btn" type="submit" disabled={!file || !consent}>Save clip</button>
          {msg && <p role="status">{msg}</p>}
        </form>
      </section>

      <section className="card stack" aria-labelledby="cov-h">
        <h2 id="cov-h">Coverage: {covered} of {wanted.length} starter signs have a verified clip</h2>
        <ul className="gloss-line" style={{ listStyle: 'none', padding: 0 }}>
          {wanted.map((g) => (
            <li key={g} className="gloss" style={{ background: have.has(g) ? 'var(--forest)' : 'var(--white)', color: have.has(g) ? 'var(--cream)' : 'var(--forest)', border: '2px solid var(--forest)' }}>
              {g}<span className="sr-only">{have.has(g) ? ' has a clip' : ' clip needed'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack" aria-labelledby="loc-h">
        <h2 id="loc-h">Clips on this device</h2>
        {local.length === 0 ? <p className="muted">None yet.</p> : (
          <table>
            <thead><tr><th>Sign</th><th>Signer</th><th>License</th><th>Reviewed</th><th></th></tr></thead>
            <tbody>
              {local.map((c) => (
                <tr key={c.gloss}>
                  <td>{c.gloss}</td><td>{c.signer}</td><td>{c.license}</td><td>
                    <label style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <input type="checkbox" checked={c.verified} style={{ width: 28, minHeight: 28 }}
                        onChange={async (e) => { await saveLocalClip({ ...c, verified: e.target.checked }); refresh() }} />
                      <span className="sr-only">Reviewed {c.gloss}</span>{c.verified ? 'Yes' : 'Not yet (won\'t play)'}
                    </label>
                  </td>
                  <td><button className="btn small secondary" onClick={async () => { await deleteLocalClip(c.gloss); refresh() }}>Delete<span className="sr-only"> {c.gloss}</span></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
