import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { auth } from '../lib/cloud/cloud'
import { useSession } from '../lib/auth/Session'
import { useT } from '../lib/i18n/ui'

/** Signed-out screen: enter your email, get a link to choose a new password. Never shown inside Settings. */
export function ForgotPassword() {
  const t = useT()
  const { parent } = useSession()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (parent) return <Navigate to="/settings" replace /> // signed in: Settings' own link signs out first

  if (!auth.requestPasswordReset) return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>{t('Forgot password?')}</h1>
      <p>Password reset needs Supabase. This is local demo mode, so there is no password to reset.</p>
      <Link className="btn" to="/login">Back to sign in</Link>
    </div>
  )

  return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>{t('Forgot password?')}</h1>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setErr(''); setBusy(true)
        try { await auth.requestPasswordReset!(email); setSent(true) } catch (e2) { setErr((e2 as Error).message) } finally { setBusy(false) }
      }}>
        <label>Enter your email<input type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setSent(false) }} required /></label>
        <button className="btn" type="submit" disabled={busy || !email.trim()}>{sent ? 'Send it again' : 'Send reset link'}</button>
      </form>
      {sent && <p role="status" className="notice"><strong>Check your email for a link to reset your password.</strong> Open it on this device.</p>}
      {err && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{err}</p>}
      <p className="muted small-print">{t('Email codes still work. A password just saves waiting for an email.')}</p>
      <p><Link to="/login">Back to sign in</Link></p>
    </div>
  )
}
