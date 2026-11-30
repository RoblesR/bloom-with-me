import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { MagicLinkRequest } from '../lib/auth/auth'
import { auth, cloudConfigured } from '../lib/cloud/cloud'
import { useSession } from '../lib/auth/Session'

function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e)
  if (/failed to fetch|network|load failed/i.test(m)) return "We couldn't reach the sign-in server. Check your internet connection and try again."
  if (/expired|invalid/i.test(m)) return 'That link or code has expired or was already used. Send a new one below.'
  if (/rate limit|too many/i.test(m)) return 'Too many sign-in emails were sent. Please wait a minute and try again.'
  return m
}

export function DemoModeNotice() {
  if (cloudConfigured) return null
  return (
    <div className="notice" role="status">
      <strong>Supabase not configured. Running in local demo mode.</strong> Sign-in is simulated and all data stays on
      this device. See <code>docs/SUPABASE_SETUP.md</code> to turn on real accounts and syncing.
    </div>
  )
}

export function Login() {
  const { parent, setParent, signOut } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState<MagicLinkRequest | null>(null)
  const [error, setError] = useState(params.get('error_description') ?? '')
  const token = params.get('token') // demo mode only

  useEffect(() => {
    if (!token || auth.mode !== 'demo') return
    auth.verify(token).then((p) => { setParent(p); navigate('/profiles') }).catch((e) => setError(friendly(e)))
  }, [token, setParent, navigate])

  useEffect(() => { if (parent && sent) navigate('/profiles') }, [parent, sent, navigate])

  if (parent) return (
    <div className="card stack">
      <h1>You're signed in</h1>
      <p>{parent.email}</p>
      <DemoModeNotice />
      <div className="row">
        <Link className="btn" to="/profiles">Choose a child</Link>
        <button className="btn secondary" onClick={signOut}>Sign out</button>
      </div>
    </div>
  )

  return (
    <div className="card stack" style={{ maxWidth: 620 }}>
      <h1>Grown-up sign in</h1>
      <DemoModeNotice />
      <p>Enter your email and we'll send you a sign-in link. There's no password to remember.</p>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setError('')
        try { setSent(await auth.requestMagicLink(email)) } catch (err) { setError(friendly(err)) }
      }}>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <button className="btn" type="submit">{sent ? 'Send it again' : 'Send my sign-in link'}</button>
      </form>
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{error}</p>}
      {sent && auth.mode === 'supabase' && (
        <div className="stack notice" role="status">
          <p><strong>Check your email ({sent.email}).</strong> Tap the link in it on this device. If you opened the email on
          another device, type the 6-digit code from the email here instead.</p>
          <form className="row" onSubmit={async (e) => {
            e.preventDefault(); setError('')
            try { setParent(await auth.verify(code, sent.email)); navigate('/profiles') } catch (err) { setError(friendly(err)) }
          }}>
            <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <button className="btn" type="submit" disabled={code.trim().length < 6}>Sign in</button>
          </form>
        </div>
      )}
      {sent && auth.mode === 'demo' && sent.devLink && (
        <div className="notice" role="status">
          <p><strong>Demo mode:</strong> no email is sent. Use this simulated link to continue.</p>
          <Link className="btn" to={sent.devLink}>Open demo sign-in link</Link>
        </div>
      )}
    </div>
  )
}
