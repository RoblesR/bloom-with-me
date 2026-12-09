import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { auth, cloudConfigured } from '../lib/cloud/cloud'
import { useSession } from '../lib/auth/Session'
import { safeNext } from '../lib/auth/next'
import { KeepSignedIn } from '../components/KeepSignedIn'
import { PasswordField } from '../components/PasswordField'
import { setKeepSignedIn, rememberLoginKind } from '../lib/auth/keepSignedIn'

/** Signer sign-in: email + password. Accounts are made by a Bloom admin (there is no sign-up here). */
export function SignerLogin() {
  const { parent, setParent, signOut } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [keep, setKeep] = useState(true)
  const next = safeNext(params.get('next'))
  const expired = params.get('reason') === 'expired'

  if (parent) return (
    <div className="card stack">
      <h1>You're signed in</h1>
      <p>{parent.email}</p>
      <div className="row">
        <Link className="btn" to={next ?? '/trace'}>{next ? 'Back to the word' : 'Open Trace & sign'}</Link>
        <button type="button" className="btn secondary" onClick={signOut}>Sign out</button>
      </div>
    </div>
  )

  return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <h1>Signer sign-in</h1>
      {expired && <p role="status" className="notice">Your sign-in expired, please sign in again.</p>}
      <p>For Bloom signers only. Your Bloom admin gave you an email and a temporary password.</p>
      {!cloudConfigured && <p className="notice" role="status">Signer accounts need Supabase. This is local demo mode, so there is nothing to sign in to.</p>}
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setError(''); setBusy(true)
        try {
          if (!auth.signInWithPassword) throw new Error('Signer sign-in needs Supabase.')
          setKeepSignedIn(keep)
          setParent(await auth.signInWithPassword(email, password))
          rememberLoginKind('signer')
          navigate(next ?? '/trace')
        } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
      }}>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} required />
        <p className="muted small-print" style={{ margin: 0 }}>Email codes still work. A password just saves waiting for an email.</p>
        <KeepSignedIn value={keep} onChange={setKeep} />
        <button className="btn" type="submit" disabled={busy || !email || !password}>Sign in</button>
      </form>
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{error}{auth.requestPasswordReset && /did not match/.test(error) && <> <Link to={`/forgot-password?email=${encodeURIComponent(email)}`}>Forgot password?</Link></>}</p>}
      <p className="muted small-print"><Link to="/login">Back to grown-up sign-in</Link></p>
    </div>
  )
}
