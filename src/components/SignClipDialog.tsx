import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/auth/Session'
import { SIGN_LANGUAGES, type SignLanguageCode } from '../lib/i18n/languages'
import { fingerspellLetters, normalizeGloss } from '../lib/sign/gloss'
import { ClipLockedError, clipId, getLocalClip, clipStorageKey, isClipLocked, saveLocalClip, type StoredClip } from '../lib/sign/signSource'
import { classifyPushError, discardClips, flushClips, LOCKED_MESSAGE, saveClipResume, verifyClipAccess, type ClipAccess } from '../lib/sign/clipAccess'

interface Slot { gloss: string; label: string; short: string }

/** The word's own sign, then each distinct letter of its fingerspelling. */
export function clipSlots(word: string): Slot[] {
  const gloss = normalizeGloss(word)
  const pretty = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  const letters = [...new Set(fingerspellLetters(word))]
  return [
    { gloss, label: `the sign for “${pretty}”`, short: pretty },
    ...letters.map((l) => ({ gloss: `FS-${l}`, label: `fingerspelling the letter ${l}`, short: l })),
  ]
}

/**
 * Add or replace the recorded clips for ONE word, for signers and admins only.
 *
 * Draft before lock: choosing or re-recording a video only keeps a draft in this window. Nothing is saved
 * or locked until "Save and lock". Saving locks each clip on this device AND on the server (the database
 * refuses any later change by anyone but the admin who may unlock). Every save re-checks the signed-in
 * account with the server first.
 */
export function SignClipDialog({ word, signLanguage, onClose }: { word: string; signLanguage: SignLanguageCode; onClose: () => void }) {
  const { parent, isAdmin, isSigner } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const slots = clipSlots(word)
  const [access, setAccess] = useState<ClipAccess | null>(null)
  const [existing, setExisting] = useState<Record<string, StoredClip | undefined>>({})
  const [drafts, setDrafts] = useState<Record<string, File>>({})
  const [unlocked, setUnlocked] = useState<string[]>([])
  const [signer, setSigner] = useState(parent?.displayName ?? '')
  const [license, setLicense] = useState('Bloom talent release v1')
  const [reviewed, setReviewed] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const closeBtn = useRef<HTMLButtonElement>(null)

  const loadExisting = useCallback(async () => {
    const next: Record<string, StoredClip | undefined> = {}
    for (const s of slots) next[s.gloss] = await getLocalClip(s.gloss, signLanguage)
    setExisting(next)
  }, [word, signLanguage]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The sign-in is gone: remember this word, then go to the right login and come back here. */
  const sessionExpired = useCallback(() => {
    const path = location.pathname === '/trace' ? `/trace?word=${encodeURIComponent(word.toUpperCase())}` : `${location.pathname}${location.search}`
    saveClipResume({ word, signLanguage, path })
    onClose()
    navigate(`${isSigner && !isAdmin ? '/signer/login' : '/login'}?reason=expired&next=${encodeURIComponent(path)}`)
  }, [location, word, signLanguage, isSigner, isAdmin, navigate, onClose])

  useEffect(() => {
    let alive = true
    closeBtn.current?.focus()
    verifyClipAccess({ isAdmin, isSigner }).then((a) => { if (alive) { setAccess(a); if (a.status === 'expired') sessionExpired() } })
    loadExisting()
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const canUnlock = access?.status === 'ok' && access.canUnlock
  const isLocked = (g: string) => isClipLocked(existing[g]) && !unlocked.includes(g)
  const draftKeys = Object.keys(drafts)
  const wordSlot = slots[0]

  const unlock = async (g: string) => {
    setErr(''); setMsg('')
    const a = await verifyClipAccess({ isAdmin, isSigner })
    setAccess(a)
    if (a.status === 'expired') { sessionExpired(); return }
    if (a.status !== 'ok' || !a.canUnlock) { setErr('Only the Bloom admin can unlock clips.'); return }
    setUnlocked((u) => [...u, g])
    setMsg('Unlocked. Record or choose a new video, then tap “Save and lock”. It locks again automatically.')
  }

  const save = async () => {
    setErr(''); setMsg(''); setBusy(true)
    try {
      const a = await verifyClipAccess({ isAdmin, isSigner })
      setAccess(a)
      if (a.status === 'expired') { sessionExpired(); return }
      if (a.status !== 'ok') { setErr('Only signers and the Bloom admin can add clips.'); return }
      const saved: string[] = []
      try {
        for (const g of draftKeys) {
          await saveLocalClip({
            gloss: g, signLanguage, blob: drafts[g], signer: signer.trim(), license: license.trim(),
            source: 'Recorded by a signer in Bloom', verified: reviewed && a.canUnlock, kind: g.startsWith('FS-') ? 'fingerspell' : 'word',
          }, { unlocker: a.canUnlock && unlocked.includes(g) })
          saved.push(g)
        }
      } catch (e) {
        if (e instanceof ClipLockedError) { setErr(LOCKED_MESSAGE); await loadExisting(); return }
        throw e
      }
      const keys = saved.map((g) => clipStorageKey(g, signLanguage))
      const res = await flushClips(keys)
      if (!res.ok && res.reason === 'expired') {
        // The clips are saved and locked on this device; they upload after signing in again.
        setDrafts({}); sessionExpired(); return
      }
      if (!res.ok && (res.reason === 'denied' || res.reason === 'error')) {
        await discardClips(keys)
        setErr(res.reason === 'denied' || classifyPushError(res.message) === 'denied'
          ? `${LOCKED_MESSAGE} (The server did not accept this change.)`
          : `Could not save: ${res.message}`)
        await loadExisting(); return
      }
      setDrafts({}); setUnlocked([])
      await loadExisting()
      setMsg(res.ok
        ? `Saved and locked ${saved.length} clip${saved.length === 1 ? '' : 's'}. Only the Bloom admin can change them now.`
        : `Saved and locked ${saved.length} clip${saved.length === 1 ? '' : 's'} on this device. ${res.message}`)
    } catch (e) {
      setErr(`Could not save: ${(e as Error).message}`)
    } finally { setBusy(false) }
  }

  const lockedWord = isLocked(wordSlot.gloss) && !canUnlock
  const canRecord = access?.status === 'ok'

  return (
    <div className="clip-dialog-backdrop">
      <div className="clip-dialog card stack" role="dialog" aria-modal="true" aria-labelledby="clip-dlg-h">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="clip-dlg-h" style={{ margin: 0 }}>Sign clips for {word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()} · {signLanguage}</h2>
          <button ref={closeBtn} type="button" className="btn small secondary" onClick={onClose}>Close</button>
        </div>
        <p className="muted small-print" style={{ margin: 0 }}>{SIGN_LANGUAGES[signLanguage]}. Real signers only. Pick or record a video for any part, re-record it as often as you like, then tap “Save and lock”. Nothing is saved or locked until then.</p>
        {!access && <p role="status">Checking your sign-in…</p>}
        {access?.status === 'denied' && <p role="alert" className="notice">Only signers and the Bloom admin can add clips. Sign in with your signer account.</p>}
        {lockedWord && <p role="status" className="notice" data-testid="locked-note">{LOCKED_MESSAGE}</p>}
        {canRecord && (
          <>
            <ul className="clip-slots" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {slots.map((s) => {
                const locked = isLocked(s.gloss)
                const has = !!existing[s.gloss]
                const draft = drafts[s.gloss]
                return (
                  <li key={s.gloss} className="clip-slot" data-gloss={s.gloss}>
                    <strong>{s.short}</strong>
                    <span className="muted small-print">
                      {locked ? '🔒 Locked' : draft ? `Draft ready: ${draft.name} (not saved yet)` : has ? 'Unlocked: choose a new video to replace' : 'No clip yet'}
                    </span>
                    {locked ? (
                      canUnlock
                        ? <button type="button" className="btn small secondary" onClick={() => unlock(s.gloss)} aria-label={`Unlock ${s.label} to replace it`}>Unlock</button>
                        : <span className="muted small-print">Only the admin can unlock</span>
                    ) : (
                      <>
                        <label className="btn small secondary clip-pick">
                          {draft ? 'Re-record' : 'Record or choose'}<span className="sr-only"> {s.label}</span>
                          <input type="file" accept="video/*" className="sr-only-input"
                            aria-label={`${draft ? 'Re-record' : 'Record or choose a video for'} ${s.label}`}
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) setDrafts((d) => ({ ...d, [s.gloss]: f })); e.target.value = '' }} />
                        </label>
                        {draft && <button type="button" className="btn small secondary" onClick={() => setDrafts((d) => { const n = { ...d }; delete n[s.gloss]; return n })} aria-label={`Discard the draft for ${s.label}`}>Discard</button>}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="row">
              <label>Signer name<input value={signer} onChange={(e) => setSigner(e.target.value)} required /></label>
              <label>License / release<input value={license} onChange={(e) => setLicense(e.target.value)} required /></label>
            </div>
            {canUnlock && (
              <label style={{ flexDirection: 'row', alignItems: 'center' }}>
                <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
                A Deaf / native reviewer has checked these (they will play)
              </label>
            )}
            <label style={{ flexDirection: 'row', alignItems: 'center' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
              The signer agreed to be recorded and to the release above. No children are filmed.
            </label>
            <button type="button" className="btn" disabled={busy || !draftKeys.length || !signer.trim() || !license.trim() || !consent} onClick={save}>
              Save and lock {draftKeys.length ? `(${draftKeys.length})` : ''}
            </button>
          </>
        )}
        {msg && <p role="status">{msg}</p>}
        {err && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{err}</p>}
        <p className="muted small-print" style={{ margin: 0 }}>Clip id: {clipId(signLanguage, wordSlot.gloss)}</p>
      </div>
    </div>
  )
}
