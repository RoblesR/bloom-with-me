import { useCallback, useEffect, useState } from 'react'
import { createSignerAccount, listSignerAccounts, type SignerAccountRow } from '../lib/cloud/cloud'

export interface SignerAccountsApi {
  create(input: { email: string; password: string; displayName?: string }): Promise<{ email: string }>
  list(): Promise<SignerAccountRow[]>
}
const realApi: SignerAccountsApi = { create: (i) => createSignerAccount(i), list: () => listSignerAccounts() }

/**
 * Admin only: create a signer login (email + temporary password). The browser only asks the create-signer
 * Edge Function; the function checks the caller is an admin and uses the server-held key. Nothing secret is here.
 */
export function SignerAccounts({ api = realApi }: { api?: SignerAccountsApi }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [rows, setRows] = useState<SignerAccountRow[]>([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(() => { api.list().then(setRows).catch(() => setRows([])) }, [api])
  useEffect(() => { refresh() }, [refresh])

  return (
    <section className="card stack" aria-labelledby="signer-accts-h">
      <h2 id="signer-accts-h">Signer logins</h2>
      <p className="muted">Signers record the sign clips. Give each one an email and a temporary password and tell them privately. They sign in at <code>/signer/login</code>. Clips they save lock automatically; only you can unlock them.</p>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setErr(''); setMsg(''); setBusy(true)
        try {
          const made = await api.create({ email: email.trim(), password, displayName: name.trim() || undefined })
          setMsg(`Created a signer login for ${made.email}. Share the temporary password with them privately.`)
          setEmail(''); setName(''); setPassword(''); refresh()
        } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
      }}>
        <div className="row">
          <label>Signer email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" /></label>
          <label>Name (optional)<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" /></label>
          <label>Temporary password (8+ characters)<input type="text" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="off" /></label>
        </div>
        <button className="btn" type="submit" disabled={busy || !email || password.length < 8}>Create signer login</button>
      </form>
      {msg && <p role="status">{msg}</p>}
      {err && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{err}</p>}
      {rows.length > 0 && (
        <ul aria-label="Existing signer logins">
          {rows.map((r) => <li key={r.user_id}>{r.display_name ? `${r.display_name} · ` : ''}{r.email}</li>)}
        </ul>
      )}
    </section>
  )
}
