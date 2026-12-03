import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/auth/Session'
import { SIGN_LANGUAGES, type SignLanguageCode } from '../lib/i18n/languages'
import { fingerspellLetters, normalizeGloss } from '../lib/sign/gloss'
import { ClipLockedError, clipId, getLocalClip, clipStorageKey, isClipLocked, saveLocalClip, type StoredClip } from '../lib/sign/signSource'
import { classifyPushError, clipOwnerEmail, CONTACT_MESSAGE, discardClips, flushClips, issueCode, LOCKED_MESSAGE, redeemCode, refreshClips, saveClipResume, submitClip, verifyClipAccess, type ClipAccess } from '../lib/sign/clipAccess'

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
  // Nobody signed in: contributions go through the server function (always locked, never verified).
  const anonymous = !parent
  const [contactEmail, setContactEmail] = useState(parent?.email ?? '')
  /** Slots unlocked by a one-time code: the single-use grant the server gave us for that one clip. */
  const [grants, setGrants] = useState<Record<string, { grant: string; email: string }>>({})
  const [codeFor, setCodeFor] = useState<string | null>(null)
  const [codeEmail, setCodeEmail] = useState(parent?.email ?? '')
  const [codeText, setCodeText] = useState('')
  /** Admin: a freshly made code for one slot, shown once, with the mailto: link. */
  const [issued, setIssued] = useState<{ gloss: string; email: string; code: string; expiresAt: string } | null>(null)
  const [issueFor, setIssueFor] = useState<string | null>(null)
  const [issueEmail, setIssueEmail] = useState('')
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
    if (anonymous) setAccess({ status: 'ok', role: 'anonymous', canUnlock: false })
    else verifyClipAccess({ isAdmin, isSigner }).then((a) => { if (alive) { setAccess(a); if (a.status === 'expired') sessionExpired() } })
    loadExisting()
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const canUnlock = access?.status === 'ok' && access.canUnlock
  const isLocked = (g: string) => isClipLocked(existing[g]) && !unlocked.includes(g) && !grants[g]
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

  const openCodeForm = (g: string) => { setCodeFor(g); setCodeText(''); setErr(''); setMsg('') }
  const redeem = async (s: Slot) => {
    setErr(''); setMsg(''); setBusy(true)
    try {
      const r = await redeemCode({ gloss: s.gloss, signLanguage, email: codeEmail.trim(), code: codeText.trim() })
      if (!r.ok) { setErr(r.message); return }
      setGrants((g) => ({ ...g, [s.gloss]: { grant: r.grant, email: r.email } }))
      setContactEmail((e) => e || r.email)
      setCodeFor(null); setCodeText('')
      setMsg('Unlocked. Record or choose a new video, then tap “Save and lock”. It locks again when you save.')
    } finally { setBusy(false) }
  }
  const startIssue = async (s: Slot) => {
    setErr(''); setMsg(''); setIssued(null); setIssueFor(s.gloss)
    setIssueEmail((await clipOwnerEmail(s.gloss, signLanguage)) ?? '')
  }
  const makeCode = async (s: Slot) => {
    setErr(''); setBusy(true)
    try {
      const a = await verifyClipAccess({ isAdmin, isSigner })
      if (a.status === 'expired') { sessionExpired(); return }
      if (a.status !== 'ok' || !a.canUnlock) { setErr('Only the Bloom admin can send unlock codes.'); return }
      const r = await issueCode({ gloss: s.gloss, signLanguage, email: issueEmail.trim() || undefined })
      if (!r.ok) { setErr(r.message); return }
      setIssued({ gloss: s.gloss, email: r.email, code: r.code, expiresAt: r.expiresAt })
    } finally { setBusy(false) }
  }
  const mailtoFor = (s: Slot, i: NonNullable<typeof issued>) => {
    const path = location.pathname === '/trace' ? `/trace?word=${encodeURIComponent(word.toUpperCase())}` : `${location.pathname}${location.search}`
    const subject = `Your Bloom unlock code for “${word.toLowerCase()}”`
    const body = `Hi,\n\nHere is your one-time Bloom unlock code for ${s.label} (${signLanguage}): ${i.code}\n\nIt works once and expires in 24 hours.\n\n1. Open ${window.location.origin}${path}\n2. Tap the sign square and pick “I have an unlock code”.\n3. Enter this email address and the code.\n\nThank you!\nRicardo`
    return `mailto:${encodeURIComponent(i.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  const save = async () => {
    setErr(''); setMsg(''); setBusy(true)
    try {
      let a: ClipAccess = { status: 'ok', role: 'anonymous', canUnlock: false }
      if (!anonymous) {
        a = await verifyClipAccess({ isAdmin, isSigner })
        setAccess(a)
        if (a.status === 'expired') { sessionExpired(); return }
        if (a.status !== 'ok') { setErr('Only signers and the Bloom admin can add clips.'); return }
      }
      const canUnlockNow = a.status === 'ok' && a.canUnlock
      const viaServer = draftKeys.filter((g) => anonymous || grants[g])
      const viaApp = draftKeys.filter((g) => !viaServer.includes(g))
      // 1) Clips that go through the server function (no-login contributions, and code-unlocked replacements).
      let serverSaved = 0
      for (const g of viaServer) {
        const grant = grants[g]
        const r = await submitClip({
          gloss: g, signLanguage, kind: g.startsWith('FS-') ? 'fingerspell' : 'word', file: drafts[g],
          name: signer.trim(), email: (grant?.email ?? contactEmail).trim(), grant: grant?.grant,
        })
        if (!r.ok) {
          setErr(r.reason === 'locked' ? LOCKED_MESSAGE : r.message)
          if (serverSaved) { await refreshClips(); await loadExisting() }
          return
        }
        serverSaved++
        setDrafts((d) => { const n = { ...d }; delete n[g]; return n })
        setGrants((x) => { const n = { ...x }; delete n[g]; return n })
      }
      if (serverSaved) await refreshClips()
      // 2) Signed-in signers and admins: saved on this device, then pushed; the database locks them.
      const saved: string[] = []
      try {
        for (const g of viaApp) {
          await saveLocalClip({
            gloss: g, signLanguage, blob: drafts[g], signer: signer.trim(), license: license.trim(),
            source: 'Recorded by a signer in Bloom', verified: reviewed && canUnlockNow, kind: g.startsWith('FS-') ? 'fingerspell' : 'word',
          }, { unlocker: canUnlockNow && unlocked.includes(g) })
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
      const total = serverSaved + saved.length
      if (anonymous || (serverSaved && !saved.length)) setMsg(CONTACT_MESSAGE)
      else setMsg(res.ok
        ? `Saved and locked ${total} clip${total === 1 ? '' : 's'}. Only the Bloom admin can change them now.`
        : `Saved and locked ${total} clip${total === 1 ? '' : 's'} on this device. ${res.message}`)
    } catch (e) {
      setErr(`Could not save: ${(e as Error).message}`)
    } finally { setBusy(false) }
  }

  const lockedWord = isLocked(wordSlot.gloss) && !canUnlock
  const canRecord = access?.status === 'ok'
  const needEmail = anonymous || Object.keys(grants).length > 0
  const saveDisabled = busy || !draftKeys.length || !signer.trim() || !consent || (needEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) || (!anonymous && !license.trim())
  const heading = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

  return (
    <div className="clip-dialog-backdrop">
      <div className="clip-dialog card stack" role="dialog" aria-modal="true" aria-labelledby="clip-dlg-h">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="clip-dlg-h" style={{ margin: 0 }}>Sign clips for {heading} · {signLanguage}</h2>
          <button ref={closeBtn} type="button" className="btn small secondary" onClick={onClose}>Close</button>
        </div>
        <p className="muted small-print" style={{ margin: 0 }}>{SIGN_LANGUAGES[signLanguage]}. Real signers only. Pick or record a video for any part, re-record it as often as you like, then tap “Save and lock”. Nothing is saved or locked until then.
          {anonymous && ' Clips from visitors are saved locked and stay hidden from children until the Bloom admin reviews them.'}</p>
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
                      {locked ? '🔒 Locked' : draft ? `Draft ready: ${draft.name} (not saved yet)` : grants[s.gloss] ? 'Unlocked with your code: choose a new video to replace' : has ? 'Unlocked: choose a new video to replace' : 'No clip yet'}
                    </span>
                    {locked ? (
                      canUnlock ? (
                        <>
                          <button type="button" className="btn small secondary" onClick={() => unlock(s.gloss)} aria-label={`Unlock ${s.label} to replace it`}>Unlock</button>
                          <button type="button" className="btn small secondary" onClick={() => startIssue(s)} aria-label={`Send an unlock code for ${s.label}`}>Send unlock code</button>
                        </>
                      ) : (
                        <>
                          <span className="muted small-print">Only the admin can unlock</span>
                          <button type="button" className="btn small secondary" onClick={() => openCodeForm(s.gloss)} aria-label={`I have an unlock code for ${s.label}`}>I have an unlock code</button>
                        </>
                      )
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
                    {codeFor === s.gloss && (
                      <form className="row clip-code-form" style={{ flexBasis: '100%' }} onSubmit={(e) => { e.preventDefault(); redeem(s) }}>
                        <label>Your email<input type="email" value={codeEmail} onChange={(e) => setCodeEmail(e.target.value)} required autoComplete="email" /></label>
                        <label>Unlock code<input value={codeText} onChange={(e) => setCodeText(e.target.value)} required autoComplete="off" autoCapitalize="characters" maxLength={12} /></label>
                        <button className="btn small" type="submit" disabled={busy || !codeEmail.trim() || codeText.trim().length < 6}>Unlock this clip</button>
                      </form>
                    )}
                    {issueFor === s.gloss && (
                      <div className="stack clip-issue" style={{ flexBasis: '100%' }}>
                        {!issued || issued.gloss !== s.gloss ? (
                          <div className="row">
                            <label>Contributor's email<input type="email" value={issueEmail} onChange={(e) => setIssueEmail(e.target.value)} autoComplete="off" /></label>
                            <button type="button" className="btn small" disabled={busy} onClick={() => makeCode(s)}>Make a one-time code</button>
                          </div>
                        ) : (
                          <div className="notice" role="status">
                            <p style={{ margin: 0 }}>Code for {issued.email}: <strong data-testid="issued-code" style={{ fontFamily: 'monospace', fontSize: '1.4rem', letterSpacing: '.1em' }}>{issued.code}</strong></p>
                            <p className="muted small-print" style={{ margin: '.2rem 0' }}>Works once, for this clip only, and expires {new Date(issued.expiresAt).toLocaleString()}. Bloom does not send anything: tap below, then press Send in your email app.</p>
                            <a className="btn small" href={mailtoFor(s, issued)}>Open email to {issued.email}</a>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="row">
              <label>{anonymous ? 'Your name' : 'Signer name'}<input value={signer} onChange={(e) => setSigner(e.target.value)} required autoComplete="name" /></label>
              {needEmail && <label>Your email (so the Bloom admin can reach you)<input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} required autoComplete="email" /></label>}
              {!anonymous && <label>License / release<input value={license} onChange={(e) => setLicense(e.target.value)} required /></label>}
            </div>
            {canUnlock && (
              <label style={{ flexDirection: 'row', alignItems: 'center' }}>
                <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
                A Deaf / native reviewer has checked these (they will play)
              </label>
            )}
            <label style={{ flexDirection: 'row', alignItems: 'center' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
              The signer agreed to be recorded and to the release. No children are filmed.
            </label>
            <button type="button" className="btn" disabled={saveDisabled} onClick={save}>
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
