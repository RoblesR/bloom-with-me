import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { auth, type MagicLinkRequest } from '../lib/auth/auth'
import { useSession } from '../lib/auth/Session'

export function Login() {
  const { parent, setParent } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<MagicLinkRequest | null>(null)
  const [error, setError] = useState('')
  const token = params.get('token')

  useEffect(() => {
    if (!token) return
    auth.verify(token).then((p) => { setParent(p); navigate('/profiles') }).catch((e: Error) => setError(e.message))
  }, [token, setParent, navigate])

  if (parent) return (
    <div className="card stack">
      <h1>You're signed in</h1>
      <p>{parent.email}</p>
      <div className="row">
        <Link className="btn" to="/profiles">Choose a child</Link>
        <button className="btn secondary" onClick={async () => { await auth.signOut(); setParent(null) }}>Sign out</button>
      </div>
    </div>
  )

  return (
    <div className="card stack" style={{ maxWidth: 620 }}>
      <h1>Grown-up sign in</h1>
      <p>Enter your email and we'll send a sign-in link. No password to remember.</p>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setError('')
        try { setSent(await auth.requestMagicLink(email)) } catch (err) { setError((err as Error).message) }
      }}>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <button className="btn" type="submit">Send my sign-in link</button>
      </form>
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{error}</p>}
      {sent && (
        <div className="notice" role="status">
          <p><strong>Demo mode:</strong> this build has no email server yet, so the link is shown here instead of being emailed to {sent.email}.
          A real auth backend is needed before launch.</p>
          {sent.devLink && <Link className="btn" to={sent.devLink}>Open sign-in link</Link>}
        </div>
      )}
    </div>
  )
}
