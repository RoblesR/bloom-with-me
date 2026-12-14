import { SIGN_LANGUAGES, type SignLanguageCode } from '../lib/i18n/languages'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listSessions, listSigners, newSigner, removeSession, removeSigner, saveSigners, upsertSession, upsertSigner } from '../lib/signers/store'
import { moveDown, moveUp, reorder } from '../lib/signers/order'
import { RATE_MAX, RATE_MIN, rateInRange } from '../lib/signers/payouts'
import type { FeaturedSigner, ReleaseStatus, SessionClip, SignerSession } from '../lib/signers/types'
import { uid } from '../lib/storage/store'
import { SignerAccounts } from '../components/SignerAccounts'
import { BUILT_IN_AVATARS, getAvatar } from '../lib/sign/avatars'

const today = () => new Date().toLocaleDateString('en-CA')

function SignerEditor({ signer, onSave }: { signer: FeaturedSigner; onSave: (s: FeaturedSigner) => void }) {
  const [s, setS] = useState(signer)
  useEffect(() => setS(signer), [signer])
  const set = <K extends keyof FeaturedSigner>(k: K, v: FeaturedSigner[K]) => setS((x) => ({ ...x, [k]: v }))
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave(s) }}>
      <div className="row">
        <label>Name<input value={s.name} onChange={(e) => set('name', e.target.value)} required /></label>
        <div className="row" role="group" aria-label="Signer photo" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Photo</span>
          <label className="btn small secondary">Take a photo
            <input type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo of the signer" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) set('photo', f) }} />
          </label>
          <label className="btn small secondary">Choose a picture
            <input type="file" accept="image/*" hidden aria-label="Choose a picture of the signer" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) set('photo', f) }} />
          </label>
        </div>
      </div>
      <div className="row" style={{ alignItems: 'center' }}>
        <label>Avatar picture (one of the four Bloom avatars)
          <select value={s.avatarId ?? ''} onChange={(e) => set('avatarId', e.target.value || undefined)} data-testid="avatar-select">
            <option value="">No avatar</option>
            {BUILT_IN_AVATARS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        {getAvatar(s.avatarId) && <img src={getAvatar(s.avatarId)!.image} alt={getAvatar(s.avatarId)!.alt} width={64} height={64} style={{ borderRadius: '50%' }} />}
      </div>
      <label>Short bio<textarea rows={3} value={s.bio} onChange={(e) => set('bio', e.target.value)} /></label>
      <label>Social links, one per line as "Label | URL" (e.g. TikTok @handle | https://www.tiktok.com/@handle)
        <textarea rows={2} value={s.links.map((l) => `${l.label} | ${l.url}`).join('\n')}
          onChange={(e) => set('links', e.target.value.split('\n').map((line) => line.split('|').map((x) => x.trim())).filter(([l, u]) => l && u && /^https?:\/\//.test(u)).map(([label, url]) => ({ label, url })))} />
      </label>
      <div className="row">
        <label>Identity, in their words (optional)<input value={s.identity ?? ''} onChange={(e) => set('identity', e.target.value)} placeholder="e.g. Deaf, CODA" /></label>
        <label style={{ flexDirection: 'row', alignItems: 'center' }}>
          <input type="checkbox" checked={s.shareIdentity} onChange={(e) => set('shareIdentity', e.target.checked)} style={{ width: 28, minHeight: 28 }} />
          They chose to share this publicly
        </label>
      </div>
      <div className="row">
        <label>Release status
          <select value={s.release.status} onChange={(e) => set('release', { ...s.release, status: e.target.value as ReleaseStatus })}>
            <option value="not-sent">Not sent</option><option value="sent">Sent, waiting</option><option value="signed">Signed</option><option value="withdrawn">Withdrawn</option>
          </select>
        </label>
        <label>Release version<input value={s.release.version ?? ''} onChange={(e) => set('release', { ...s.release, version: e.target.value })} placeholder="v1" /></label>
        <label>Signed on<input type="date" value={s.release.signedOn ?? ''} onChange={(e) => set('release', { ...s.release, signedOn: e.target.value })} /></label>
      </div>
      <div className="row">
        <label>Hourly rate ($)<input type="number" min={0} step={5} value={s.hourlyRate} onChange={(e) => set('hourlyRate', Number(e.target.value))} /></label>
        <label>Bonus rule
          <select value={s.bonusRule.kind} onChange={(e) => set('bonusRule', e.target.value === 'none' ? { kind: 'none' } : { kind: e.target.value as 'per-verified-clip' | 'per-100-uses', amount: 'amount' in s.bonusRule ? s.bonusRule.amount : 5 })}>
            <option value="none">None</option><option value="per-verified-clip">$ per verified clip</option><option value="per-100-uses">$ per 100 clip plays</option>
          </select>
        </label>
        {s.bonusRule.kind !== 'none' && (
          <label>Bonus amount ($)<input type="number" min={0} step={1} value={s.bonusRule.amount} onChange={(e) => set('bonusRule', { ...s.bonusRule, amount: Number(e.target.value) } as FeaturedSigner['bonusRule'])} /></label>
        )}
      </div>
      {!rateInRange(s.hourlyRate) && <p className="notice">Heads up: the program range is ${RATE_MIN}–${RATE_MAX}/hour.</p>}
      <label style={{ flexDirection: 'row', alignItems: 'center' }}>
        <input type="checkbox" checked={s.published} onChange={(e) => set('published', e.target.checked)} style={{ width: 28, minHeight: 28 }} />
        Show on "Meet our signers" (only once the release is signed)
      </label>
      <button className="btn" type="submit">Save signer</button>
    </form>
  )
}

function SessionEditor({ session, onChange, onRemove }: { session: SignerSession; onChange: (s: SignerSession) => void; onRemove: () => void }) {
  const [gloss, setGloss] = useState('')
  const [signLanguage, setSignLanguage] = useState<SignLanguageCode>('ASL')
  const [english, setEnglish] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const addClip = () => {
    if (!gloss.trim() || !english.trim()) return
    if (!file && (start === '' || end === '' || Number(end) <= Number(start))) return
    const clip: SessionClip = { id: uid('clip_'), gloss: gloss.trim(), signLanguage, english: english.trim(), verified: false, createdAt: Date.now(),
      ...(file ? { file } : { startSec: Number(start), endSec: Number(end) }) }
    onChange({ ...session, clips: [...session.clips, clip] })
    setGloss(''); setEnglish(''); setStart(''); setEnd(''); setFile(null)
  }
  const setLang = (id: string, v: SignLanguageCode) => onChange({ ...session, clips: session.clips.map((c) => (c.id === id ? { ...c, signLanguage: v, verified: false, verifiedAt: undefined } : c)) })
  const setVerified = (id: string, v: boolean) => onChange({ ...session, clips: session.clips.map((c) => (c.id === id ? { ...c, verified: v, verifiedAt: v ? Date.now() : undefined } : c)) })
  return (
    <details className="card">
      <summary><strong>{session.title}</strong> · {session.date} · {session.hours} h · {session.clips.length} clips</summary>
      <div className="stack" style={{ marginTop: '.8rem' }}>
        <label>Session video (stored on this device)<input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange({ ...session, video: f }) }} /></label>
        <label>…or hosted video URL<input value={session.videoUrl ?? ''} onChange={(e) => onChange({ ...session, videoUrl: e.target.value })} placeholder="https://…" /></label>
        <h4>Tag a clip</h4>
        <div className="row">
          <label>Sign language<select value={signLanguage} onChange={(e) => setSignLanguage(e.target.value as SignLanguageCode)}>
            {(Object.keys(SIGN_LANGUAGES) as SignLanguageCode[]).map((sl) => <option key={sl} value={sl}>{sl}: {SIGN_LANGUAGES[sl]}</option>)}
          </select></label>
          <label>Gloss<input value={gloss} onChange={(e) => setGloss(e.target.value)} placeholder="DOG or PHRASE-CAN-I-PET-YOUR-DOG" /></label>
          <label>English<input value={english} onChange={(e) => setEnglish(e.target.value)} placeholder="dog" /></label>
          <label>Start (s)<input type="number" step="0.1" min={0} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label>End (s)<input type="number" step="0.1" min={0} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          <label>or a separate clip file<input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          <button type="button" className="btn small" onClick={addClip}>Add clip</button>
        </div>
        {session.clips.length > 0 && (
          <table>
            <thead><tr><th>Sign language</th><th>Gloss</th><th>English</th><th>Range</th><th>Reviewed by a Deaf reviewer of that sign language</th><th></th></tr></thead>
            <tbody>{session.clips.map((c) => (
              <tr key={c.id}>
                <td><select aria-label={`Sign language for ${c.gloss}`} value={c.signLanguage ?? 'ASL'} onChange={(e) => setLang(c.id, e.target.value as SignLanguageCode)}>
                  {(Object.keys(SIGN_LANGUAGES) as SignLanguageCode[]).map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                </select></td>
                <td>{c.gloss.toUpperCase()}</td><td>{c.english}</td><td>{c.file ? 'own file' : `${c.startSec}–${c.endSec}s`}</td>
                <td><input type="checkbox" aria-label={`Verified ${c.gloss}`} checked={c.verified} onChange={(e) => setVerified(c.id, e.target.checked)} style={{ width: 28, minHeight: 28 }} /></td>
                <td><button className="btn small secondary" onClick={() => onChange({ ...session, clips: session.clips.filter((x) => x.id !== c.id) })}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <button className="btn small secondary" style={{ alignSelf: 'flex-start' }} onClick={onRemove}>Delete session</button>
      </div>
    </details>
  )
}

/** Admin: add, remove, reorder featured signers; attach sessions and tag clips. */
export function SignersAdmin() {
  const [signers, setSigners] = useState<FeaturedSigner[]>([])
  const [sessions, setSessions] = useState<SignerSession[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [sTitle, setSTitle] = useState('')
  const [sDate, setSDate] = useState(today())
  const [sHours, setSHours] = useState('1')

  const refresh = useCallback(async () => { setSigners(await listSigners()); setSessions(await listSessions()) }, [])
  useEffect(() => { refresh() }, [refresh])
  const persistOrder = async (list: FeaturedSigner[]) => { setSigners(list); await saveSigners(list) }
  const sel = signers.find((s) => s.id === selected) ?? null

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>Featured signers (admin)</h1>
        <div className="row"><Link className="btn small secondary" to="/signers">View public page</Link><Link className="btn small secondary" to="/admin/payouts">Payouts</Link></div>
      </div>
      <SignerAccounts />
      <section className="card stack" aria-labelledby="avatars-admin-h">
        <h2 id="avatars-admin-h">Built-in avatar signers</h2>
        <p className="muted">These four are always on the public page and cannot be removed. They perform signs only from Ricardo's own recorded hand clips. You can also give a signer profile one of these pictures (Edit, then Avatar picture).</p>
        <ul className="row" style={{ listStyle: 'none', padding: 0, flexWrap: 'wrap' }}>
          {BUILT_IN_AVATARS.map((a) => (
            <li key={a.id} className="avatar-chip" data-testid="builtin-avatar">
              <img src={a.image} alt="" /><strong>{a.name}</strong>
              <button type="button" className="btn small secondary" onClick={async () => { const s = { ...newSigner(a.name), avatarId: a.id }; await upsertSigner(s); setSelected(s.id); refresh() }}>Add a profile<span className="sr-only"> for {a.name}</span></button>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stack">
        <h2>Order on the public page</h2>
        <p className="muted">Drag to reorder, or use the up and down buttons.</p>
        <ol className="admin-list">
          {signers.map((s, i) => (
            <li key={s.id} draggable className={dragIdx === i ? 'dragging' : ''}
              onDragStart={() => setDragIdx(i)} onDragEnd={() => setDragIdx(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (dragIdx !== null) persistOrder(reorder(signers, dragIdx, i)); setDragIdx(null) }}>
              <span className="drag-handle" aria-hidden="true">⠿</span>
              <strong style={{ minWidth: 160 }}>{i + 1}. {s.name}</strong>
              <span className="badge">{s.release.status === 'signed' ? 'release signed' : `release ${s.release.status}`}</span>
              {s.published && <span className="badge">public</span>}
              <button className="btn small secondary" onClick={() => persistOrder(moveUp(signers, s.id))} disabled={i === 0}>↑<span className="sr-only"> Move {s.name} up</span></button>
              <button className="btn small secondary" onClick={() => persistOrder(moveDown(signers, s.id))} disabled={i === signers.length - 1}>↓<span className="sr-only"> Move {s.name} down</span></button>
              <button className="btn small" onClick={() => setSelected(s.id)}>Edit<span className="sr-only"> {s.name}</span></button>
              <button className="btn small secondary" onClick={async () => { if (confirm(`Remove ${s.name} and their sessions?`)) { await removeSigner(s.id); if (selected === s.id) setSelected(null); refresh() } }}>Remove<span className="sr-only"> {s.name}</span></button>
            </li>
          ))}
        </ol>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!newName.trim()) return; const s = newSigner(newName); await upsertSigner(s); setNewName(''); setSelected(s.id); refresh() }}>
          <label>New signer name<input value={newName} onChange={(e) => setNewName(e.target.value)} /></label>
          <button className="btn" type="submit">Add signer</button>
        </form>
      </section>
      {sel && (
        <section className="card stack" aria-labelledby="edit-h">
          <h2 id="edit-h">Edit {sel.name}</h2>
          <SignerEditor signer={sel} onSave={async (s) => { await upsertSigner(s); refresh() }} />
          <h3>Sessions</h3>
          {sessions.filter((x) => x.signerId === sel.id).map((sess) => (
            <SessionEditor key={sess.id} session={sess}
              onChange={async (s) => { await upsertSession(s); refresh() }}
              onRemove={async () => { await removeSession(sess.id); refresh() }} />
          ))}
          <form className="row" onSubmit={async (e) => {
            e.preventDefault(); if (!sTitle.trim()) return
            await upsertSession({ id: uid('sess_'), signerId: sel.id, title: sTitle.trim(), description: '', date: sDate, hours: Number(sHours) || 0, clips: [], createdAt: Date.now() })
            setSTitle(''); refresh()
          }}>
            <label>Session title<input value={sTitle} onChange={(e) => setSTitle(e.target.value)} placeholder="Basic words with flashcards" /></label>
            <label>Date<input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} /></label>
            <label>Hours<input type="number" step="0.25" min={0} value={sHours} onChange={(e) => setSHours(e.target.value)} /></label>
            <button className="btn" type="submit">Add session</button>
          </form>
          {sel.release.status !== 'signed' && <p className="notice">Clips from {sel.name} won't appear in the sign library or on the public page until the release is marked signed.</p>}
        </section>
      )}
    </div>
  )
}
