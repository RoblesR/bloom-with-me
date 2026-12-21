import { useEffect, useState } from 'react'
import { clipId, clipSignLanguage, clipStorageKey, ClipLockedError, deleteLocalClip, defaultSignSource, isClipLocked, isPlayable, listLocalClips, MANIFEST, saveLocalClip, type StoredClip } from '../lib/sign/signSource'
import { useSession } from '../lib/auth/Session'
import { EXPIRED_MESSAGE, flushClips, LOCKED_MESSAGE, verifyClipAccess } from '../lib/sign/clipAccess'
import { SIGN_LANGUAGES, type SignLanguageCode } from '../lib/i18n/languages'
import { normalizeGloss } from '../lib/sign/gloss'
import type { SignClip } from '../lib/sign/types'

/** What a grown-up types or picks, as the stored sign id: a single letter "A" means the fingerspelled letter FS-A. */
export function uploadGloss(input: string): string {
  const g = normalizeGloss(input)
  return /^[A-ZÑ]$/.test(g) ? 'FS-' + g : g
}

/** Stored sign id shown in plain words: FS-A -> A, THANK-YOU -> THANK YOU. */
export function friendlyGloss(g: string): string {
  return g.startsWith('FS-') ? g.slice(3) : g.replace(/-/g, ' ')
}

/** Parent/admin page: upload a recorded clip for a gloss (stored on this device) and see coverage. */
export function SignLibrary() {
  const [local, setLocal] = useState<StoredClip[]>([])
  const [all, setAll] = useState<SignClip[]>([])
  const [gloss, setGloss] = useState('')
  const [picked, setPicked] = useState('')
  const [signLanguage, setSignLanguage] = useState<SignLanguageCode>('ASL')
  const [coverLang, setCoverLang] = useState<SignLanguageCode>('ASL')
  const [signer, setSigner] = useState('')
  const [license, setLicense] = useState('Bloom talent release v1')
  const [verified, setVerified] = useState(false)
  const [consent, setConsent] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState('')
  const { isAdmin, isSigner } = useSession()
  /** Ask the server who is signed in right now. Only the unlocker admin may replace, delete or re-review a locked clip. */
  const guard = async (run: (unlocker: boolean) => Promise<unknown>, keys: string[] = []) => {
    const a = await verifyClipAccess({ isAdmin, isSigner })
    if (a.status === 'expired') { setMsg(EXPIRED_MESSAGE); return }
    if (a.status !== 'ok') { setMsg('Only signers and the Bloom admin can change clips.'); return }
    try {
      await run(a.canUnlock)
      const res = keys.length ? await flushClips(keys) : { ok: true as const }
      setMsg(res.ok ? '' : res.reason === 'denied' ? LOCKED_MESSAGE : res.message)
    } catch (e) {
      setMsg(e instanceof ClipLockedError ? LOCKED_MESSAGE : (e as Error).message)
    }
    refresh()
  }

  const refresh = async () => {
    setLocal(await listLocalClips())
    setAll(await defaultSignSource().list())
  }
  useEffect(() => { refresh() }, [])

  // Coverage is per sign language: an ASL clip does not cover LSM or CSL.
  const have = new Set(all.filter((c) => isPlayable(c) && clipSignLanguage(c) === coverLang).map((c) => normalizeGloss(c.gloss)))
  const wanted = MANIFEST.wanted
  const covered = wanted.filter((g) => have.has(g)).length

  return (
    <div className="stack">
      <h1>Upload ASL clip</h1>
      <p>
        Every sign in Bloom With Me is a real person signing. Nothing here is generated or animated. A clip plays only
        once it has a license or release and a Deaf / native reviewer of its sign language (ASL, LSM, CSL) has marked it verified. Record a Deaf or fluent signer
        (see <code>docs/SIGN_LIBRARY.md</code> for the recording spec), then upload one clip per sign.
      </p>
      <section className="card stack" aria-labelledby="up-h">
        <h2 id="up-h">Upload a clip</h2>
        <form className="stack upload-form" onSubmit={async (e) => {
          e.preventDefault()
          if (!file || !gloss.trim() || !signer.trim() || !consent) return
          const savedGloss = uploadGloss(gloss)
          await guard((unlocker) => saveLocalClip({ gloss: savedGloss, signLanguage, blob: file, signer, license, source: 'Uploaded on this device', verified, kind: savedGloss.startsWith('FS-') ? 'fingerspell' : 'word' }, { unlocker }), [clipStorageKey(savedGloss, signLanguage)])
          setMsg((m) => m || `Saved and locked ${clipId(signLanguage, savedGloss)}. Only the Bloom admin can change it now.`)
          setGloss(''); setPicked(''); setFile(null); setVerified(false); setConsent(false)
          refresh()
        }}>
          <div className="upload-fields">
            <label>Sign language
              <select value={signLanguage} onChange={(e) => setSignLanguage(e.target.value as SignLanguageCode)}>
                {(Object.keys(SIGN_LANGUAGES) as SignLanguageCode[]).map((sl) => <option key={sl} value={sl}>{sl}: {SIGN_LANGUAGES[sl]}</option>)}
              </select>
            </label>
            <label>Word or letter
              <input value={gloss} onChange={(e) => { setGloss(e.target.value); setPicked('') }} placeholder="e.g. HUNGRY or A" autoCapitalize="characters" required />
            </label>
            <label>Or pick a word or letter from the list
              <select value={picked} onChange={(e) => { setPicked(e.target.value); if (e.target.value) setGloss(friendlyGloss(e.target.value)) }}>
                <option value="">Choose from the list…</option>
                <optgroup label="Words">{wanted.filter((g) => !g.startsWith('FS-')).map((g) => <option key={g} value={g}>{friendlyGloss(g)}</option>)}</optgroup>
                <optgroup label="Letters">{wanted.filter((g) => g.startsWith('FS-')).map((g) => <option key={g} value={g}>{friendlyGloss(g)}</option>)}</optgroup>
              </select>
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
            A Deaf / native {signLanguage} reviewer checked this clip.
          </label>
          <button className="btn" type="submit" disabled={!file || !consent}>Save clip</button>
          {msg && <p role="status">{msg}</p>}
        </form>
      </section>

      <section className="card stack" aria-labelledby="cov-h">
        <h2 id="cov-h">Coverage ({coverLang}): {covered} of {wanted.length} starter signs have a verified clip</h2>
        <div className="row" role="group" aria-label="Coverage for sign language">
          {(Object.keys(SIGN_LANGUAGES) as SignLanguageCode[]).map((sl) => (
            <button key={sl} type="button" className={`btn small ${sl === coverLang ? '' : 'secondary'}`} aria-pressed={sl === coverLang} onClick={() => setCoverLang(sl)}>{sl}</button>
          ))}
        </div>
        <p className="muted small-print" style={{ margin: 0 }}>LSM and CSL have their own alphabets and handshapes, so every sign language needs its own alphabet (FS-A to FS-Z) and core signs, recorded by native signers and checked by Deaf reviewers of that language.</p>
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
            <thead><tr><th>Language</th><th>Sign</th><th>Signer</th><th>License</th><th>Reviewed</th><th></th></tr></thead>
            <tbody>
              {local.map((c) => (
                <tr key={clipId(clipSignLanguage(c), c.gloss)}>
                  <td>
                    <select aria-label={`Sign language for ${c.gloss}`} value={clipSignLanguage(c)}
                      onChange={(e) => guard(async (unlocker) => { await deleteLocalClip(c.gloss, clipSignLanguage(c), { unlocker }); await saveLocalClip({ ...c, signLanguage: e.target.value as SignLanguageCode, verified: false }, { unlocker }) }, [clipStorageKey(c.gloss, clipSignLanguage(c)), clipStorageKey(c.gloss, e.target.value as SignLanguageCode)])}>
                      {(Object.keys(SIGN_LANGUAGES) as SignLanguageCode[]).map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                    </select>
                  </td>
                  <td>{c.gloss}</td><td>{c.signer}</td><td>{c.license}</td><td>
                    <label style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <input type="checkbox" checked={c.verified} style={{ width: 28, minHeight: 28 }}
                        onChange={(e) => guard((unlocker) => saveLocalClip({ ...c, verified: e.target.checked }, { unlocker }), [clipStorageKey(c.gloss, clipSignLanguage(c))])} />
                      <span className="sr-only">Reviewed {c.gloss}</span>{c.verified ? 'Yes' : 'Not yet (won\'t play)'}
                    </label>
                  </td>
                  <td>{isClipLocked(c) && <span title="Locked: only the Bloom admin can change it" aria-label="Locked">🔒 </span>}<button className="btn small secondary" onClick={() => guard((unlocker) => deleteLocalClip(c.gloss, clipSignLanguage(c), { unlocker }), [clipStorageKey(c.gloss, clipSignLanguage(c))])}>Delete<span className="sr-only"> {c.gloss}</span></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
