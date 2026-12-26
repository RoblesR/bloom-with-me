import { useEffect, useId, useState, type FormEvent } from 'react'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import {
  CODE_MAX, CODE_MIN, buildAlertMessage, clearEmergencyFingerprint, enrollEmergencyFingerprint,
  getEmergencyAlertStatus, isPlatformBiometricAvailable, resetEmergencyAlertConfig, setEmergencyCode,
  validateEmergencyCode, verifyEmergencyCode, verifyEmergencyFingerprint,
} from '../lib/safety/emergencyAlert'

/**
 * Grown-ups only: Missing-child Emergency Alert setup and trigger.
 * The code and fingerprint are stored on this device only, under the signed-in parent's own profile.
 * Kids never reach this: /settings requires a signed-in grown-up, and this renders nothing without one.
 */
export function EmergencyAlertSection() {
  const { parent } = useSession()
  const { child } = useCurrentChild()
  if (!parent) return null
  const defaultChildName = child && (!child.parentId || child.parentId === parent.id) ? child.name : ''
  return <EmergencyAlertPanel key={parent.id} parentId={parent.id} parentLabel={parent.displayName || parent.email} defaultChildName={defaultChildName} />
}

function EmergencyAlertPanel({ parentId, parentLabel, defaultChildName }: { parentId: string; parentLabel: string; defaultChildName: string }) {
  const uid = useId()
  const [status, setStatus] = useState(() => getEmergencyAlertStatus(parentId))
  const [bioAvailable, setBioAvailable] = useState<boolean | null>(null)
  const refresh = () => setStatus(getEmergencyAlertStatus(parentId))

  useEffect(() => { let live = true; isPlatformBiometricAvailable().then((v) => { if (live) setBioAvailable(v) }); return () => { live = false } }, [])

  // Setup form
  const [code, setCode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [setupMsg, setSetupMsg] = useState('')
  const [setupErr, setSetupErr] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  // Trigger form
  const [typed, setTyped] = useState('')
  const [triggerErr, setTriggerErr] = useState('')
  const [typedName, setTypedName] = useState<string | null>(null)
  const childName = typedName ?? defaultChildName
  const [lastSeen, setLastSeen] = useState('')

  // Active alert
  const [active, setActive] = useState<{ at: Date; childName: string; lastSeen: string } | null>(null)
  const [copyMsg, setCopyMsg] = useState('')

  const showSetup = !status.configured || editing

  const saveCode = async (e: FormEvent) => {
    e.preventDefault()
    setSetupErr(''); setSetupMsg('')
    const err = validateEmergencyCode(code)
    if (err) { setSetupErr(err); return }
    if (code.trim() !== confirm.trim()) { setSetupErr('The two codes do not match.'); return }
    const res = await setEmergencyCode(parentId, code)
    if (!res.ok) { setSetupErr(res.error); return }
    setCode(''); setConfirm(''); setEditing(false)
    setSetupMsg('Your secret code is saved on this device for your profile only.')
    refresh()
  }

  const enroll = async () => {
    setBusy(true); setSetupErr(''); setSetupMsg('')
    const res = await enrollEmergencyFingerprint(parentId, parentLabel)
    setBusy(false)
    if (res.ok) setSetupMsg('Fingerprint enrolled on this device. If you forget your code, hold your finger on the sensor to trigger the alert.')
    else setSetupErr(res.error)
    refresh()
  }

  const activate = () => {
    setActive({ at: new Date(), childName: childName.trim() || defaultChildName, lastSeen })
    setTyped(''); setTriggerErr(''); setCopyMsg('')
  }

  const triggerWithCode = async (e: FormEvent) => {
    e.preventDefault()
    setTriggerErr('')
    if (!typed.trim()) { setTriggerErr('Type your secret code, or use your fingerprint.'); return }
    if (await verifyEmergencyCode(parentId, typed)) activate()
    else setTriggerErr(status.fingerprintEnrolled ? 'That code is not right. Try again, or use your fingerprint.' : 'That code is not right. Try again.')
  }

  const triggerWithFingerprint = async () => {
    setTriggerErr('')
    setBusy(true)
    const ok = await verifyEmergencyFingerprint(parentId)
    setBusy(false)
    if (ok) activate()
    else setTriggerErr('Fingerprint not recognized or cancelled. You can type your code instead.')
  }

  const message = active ? buildAlertMessage(active) : ''

  const copyAlert = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopyMsg('Alert message copied.')
    } catch { setCopyMsg('Could not copy automatically. Press and hold the message to copy it.') }
  }

  const shareAlert = async () => {
    try { await navigator.share({ title: 'Missing child alert', text: message }) } catch { /* cancelled */ }
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <section className="card stack" aria-label="Emergency Alert (Missing Child)">
      <h2>Emergency Alert (Missing Child)</h2>
      <p className="muted" style={{ margin: 0 }}>
        For grown-ups only. Set a secret 4–8 character code, and optionally your fingerprint, so you can quickly bring up a
        missing-child alert with Call 911 and a ready-to-share message. Your code and fingerprint stay on this device, tied to
        your own parent profile only. They are never uploaded or shared with other profiles.
      </p>

      {showSetup && (
        <form className="stack" onSubmit={saveCode} aria-label={status.configured ? 'Change secret code' : 'Set up secret code'}>
          <h3 style={{ margin: 0 }}>{status.configured ? 'Change your secret code' : 'Step 1: Set your secret code'}</h3>
          <label htmlFor={uid + '-code'}>Secret code ({CODE_MIN}–{CODE_MAX} letters or numbers)
            <input id={uid + '-code'} type="password" autoComplete="new-password" maxLength={CODE_MAX + 4} value={code}
              onChange={(e) => setCode(e.target.value)} />
          </label>
          <label htmlFor={uid + '-confirm'}>Type the code again
            <input id={uid + '-confirm'} type="password" autoComplete="new-password" maxLength={CODE_MAX + 4} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <div className="row">
            <button type="submit" className="btn">{status.configured ? 'Save new code' : 'Save secret code'}</button>
            {status.configured && <button type="button" className="btn secondary" onClick={() => { setEditing(false); setCode(''); setConfirm(''); setSetupErr('') }}>Cancel</button>}
          </div>
        </form>
      )}

      {setupErr && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{setupErr}</p>}
      {setupMsg && <p role="status" style={{ margin: 0, fontWeight: 700 }}>{setupMsg}</p>}

      {status.configured && (
        <div className="stack" style={{ gap: '.5rem' }}>
          <h3 style={{ margin: 0 }}>Fingerprint bypass{status.fingerprintEnrolled ? ' (enrolled)' : ''}</h3>
          {status.fingerprintEnrolled ? (
            <>
              <p style={{ margin: 0 }}>Your fingerprint is enrolled on this device for your profile only. If you forget your code, hold your finger on the sensor to trigger the alert.</p>
              <div className="row">
                {bioAvailable && <button type="button" className="btn secondary" onClick={enroll} disabled={busy}>Re-enroll fingerprint</button>}
                <button type="button" className="btn secondary" onClick={() => { clearEmergencyFingerprint(parentId); refresh(); setSetupMsg('Fingerprint removed. Your code still works.') }}>Remove fingerprint</button>
              </div>
            </>
          ) : bioAvailable ? (
            <>
              <p style={{ margin: 0 }}>Enroll your fingerprint so you can hold your finger on the sensor if you forget your code. Your fingerprint stays strictly on this device, for this parent profile only.</p>
              <div className="row">
                <button type="button" className="btn" onClick={enroll} disabled={busy}>Enroll Fingerprint Bypass</button>
              </div>
            </>
          ) : bioAvailable === false ? (
            <p className="muted" style={{ margin: 0 }}>This browser or device does not support fingerprint sign-in, so the fingerprint bypass is unavailable here. Your secret code still works.</p>
          ) : null}
        </div>
      )}

      {status.configured && !active && (
        <div className="stack" aria-label="Trigger emergency alert" style={{ borderTop: '2px solid #eee', paddingTop: '.75rem' }}>
          <h3 style={{ margin: 0 }}>Trigger the alert</h3>
          <label htmlFor={uid + '-child'}>Child&apos;s name (optional)
            <input id={uid + '-child'} value={childName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" />
          </label>
          <label htmlFor={uid + '-seen'}>Last seen / clothing (optional)
            <input id={uid + '-seen'} value={lastSeen} onChange={(e) => setLastSeen(e.target.value)} autoComplete="off" placeholder="e.g. playground, red jacket" />
          </label>

          {status.fingerprintEnrolled && (
            <div className="stack" style={{ gap: '.35rem' }}>
              <button type="button" className="btn coral big" onClick={triggerWithFingerprint} disabled={busy} style={{ fontWeight: 800 }}>
                Use Fingerprint (Forgot Code)
              </button>
              <p className="muted" style={{ margin: 0 }}>Quickest way: hold your enrolled finger on the sensor. It works in place of your code.</p>
              <p style={{ margin: '.25rem 0 0', fontWeight: 700 }}>Or type your code:</p>
            </div>
          )}

          <form className="stack" onSubmit={triggerWithCode} style={{ gap: '.5rem' }}>
            <label htmlFor={uid + '-typed'}>Secret code
              <input id={uid + '-typed'} type="password" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
            <div className="row">
              <button type="submit" className={status.fingerprintEnrolled ? 'btn secondary' : 'btn coral'}>Trigger Emergency Alert</button>
            </div>
          </form>
          {triggerErr && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{triggerErr}</p>}
        </div>
      )}

      {active && (
        <div className="stack" role="alert" aria-label="Active missing child alert"
          style={{ background: '#b00020', color: '#fff', border: '4px solid #ffd400', borderRadius: 16, padding: '1rem' }}>
          <h3 style={{ margin: 0, color: '#fff', fontSize: '1.6rem' }}>MISSING CHILD ALERT</h3>
          <p style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>{active.childName || 'Child'}</p>
          <p style={{ margin: 0 }}>Time: {active.at.toLocaleString()}</p>
          {active.lastSeen.trim() && <p style={{ margin: 0 }}>Last seen / clothing: {active.lastSeen.trim()}</p>}
          <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit', background: 'rgba(255,255,255,.12)', padding: '.5rem', borderRadius: 8 }}>{message}</pre>
          <div className="row">
            <a href="tel:911" className="btn big" style={{ background: '#ffd400', color: '#000', borderColor: '#ffd400', fontWeight: 900 }}>Call 911</a>
            <button type="button" className="btn" onClick={copyAlert}>Copy Alert Message</button>
            {canShare && <button type="button" className="btn" onClick={shareAlert}>Share Alert</button>}
          </div>
          {copyMsg && <p role="status" style={{ margin: 0 }}>{copyMsg}</p>}
          <div className="row">
            <button type="button" className="btn secondary" onClick={() => { setActive(null); setCopyMsg('') }}>Stand Down / Clear Alert</button>
          </div>
        </div>
      )}

      {status.configured && !showSetup && (
        <div className="row">
          <button type="button" className="btn small secondary" onClick={() => { setEditing(true); setSetupMsg(''); setSetupErr('') }}>Change secret code</button>
          <button type="button" className="btn small secondary" onClick={() => {
            if (!window.confirm('Remove your emergency alert code and fingerprint from this device?')) return
            resetEmergencyAlertConfig(parentId); setActive(null); refresh(); setSetupMsg('Emergency alert setup removed from this device.')
          }}>Reset emergency alert setup</button>
        </div>
      )}
    </section>
  )
}
