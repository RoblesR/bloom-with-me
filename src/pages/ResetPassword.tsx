import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { auth } from '../lib/cloud/cloud'
import { PasswordField } from '../components/PasswordField'
import { afterSignIn } from './Login'

/**
 * Where the "reset your password" email link lands. Only works with a valid recovery session from that link:
 * opened any other way it goes home, and an expired or used link says so and offers a new one.
 */
export function ResetPassword() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'none'>('checking')
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let alive = true
    if (!auth.recoveryStatus) { setStatus('none'); return }
    auth.recoveryStatus().then((s) => { if (alive) setStatus(s) }).catch(() => { if (alive) setStatus('invalid') })
    return () => { alive = false }
  }, [])

  if (status === 'none' && !saved) return <Navigate to="/" replace />
  if (status === 'checking') return <p role="status">Checking your reset link…</p>

  if (status === 'invalid') return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>This reset link has expired</h1>
      <p>Reset links work once and only for a short time. Send yourself a new one.</p>
      <Link className="btn" to="/forgot-password">Send a new link</Link>
    </div>
  )

  if (saved) return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>Password saved</h1>
      <p role="status">You're signed in. Next time you can use your email and password, or ask for a code.</p>
      <button type="button" className="btn" onClick={() => navigate(afterSignIn(), { replace: true })}>Continue</button>
    </div>
  )

  return (
    <form className="card stack" style={{ maxWidth: 520 }} aria-label="Choose a new password" onSubmit={async (e) => {
      e.preventDefault(); setErr('')
      if (pw.length < 8) { setErr('Use 8 or more characters.'); return }
      if (pw !== again) { setErr('The two passwords do not match.'); return }
      setBusy(true)
      try { await auth.setPassword!(pw); auth.clearRecovery?.(); setSaved(true) }
      catch (e2) { setErr((e2 as Error).message) } finally { setBusy(false) }
    }}>
      <h1>Choose a new password</h1>
      <PasswordField label="New password (8 or more characters)" autoComplete="new-password" minLength={8} value={pw} onChange={setPw} required />
      <PasswordField label="Type it again" autoComplete="new-password" minLength={8} value={again} onChange={setAgain} required />
      <button className="btn" type="submit" disabled={busy || pw.length < 8 || !again}>Save password</button>
      {err && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{err}</p>}
    </form>
  )
}
