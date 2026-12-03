import { useState } from 'react'
import { auth } from '../lib/cloud/cloud'

/** Optional: signed-in grown-ups can add a password, so next time they can sign in with email + password instead of waiting for a code. */
export function SetPassword() {
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (!auth.setPassword) return null
  return (
    <form className="stack" aria-label="Set a password" onSubmit={async (e) => {
      e.preventDefault(); setErr(''); setMsg('')
      if (pw !== again) { setErr('The two passwords do not match.'); return }
      setBusy(true)
      try { await auth.setPassword!(pw); setMsg('Password saved. Next time you can sign in with your email and password.'); setPw(''); setAgain('') }
      catch (e2) { setErr((e2 as Error).message) } finally { setBusy(false) }
    }}>
      <h3>Sign in with a password (optional)</h3>
      <p className="muted">Email codes still work. A password just saves waiting for an email.</p>
      <label>New password (8 or more characters)<input type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      <label>Type it again<input type="password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
      <button className="btn secondary" type="submit" disabled={busy || pw.length < 8}>Save password</button>
      {msg && <p role="status">{msg}</p>}
      {err && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{err}</p>}
    </form>
  )
}
