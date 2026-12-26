import { useState } from 'react'
import { isValidEmail, mailtoHref, sendBloomEmail, type BloomEmail } from '../../lib/mail/bloomEmail'

/** Parent/teacher email field plus a ready-to-send action, with mailto fallback and a Custom SMTP hook. */
export function EmailCodeForm({
  idPrefix, label, build, disabled, onSent,
}: {
  idPrefix: string
  label: string
  build: (to: string) => BloomEmail
  disabled?: boolean
  onSent?: (how: 'smtp' | 'mailto', to: string) => void
}) {
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const email = isValidEmail(to) ? build(to) : null

  const send = async () => {
    setError('')
    if (!email) { setError('Enter a valid email address.'); return }
    setBusy(true)
    try {
      const how = await sendBloomEmail(email)
      if (how === 'mailto' && typeof window !== 'undefined') window.location.href = mailtoHref(email)
      onSent?.(how, email.to)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack roles-email-code" style={{ gap: '.45rem' }}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label htmlFor={`${idPrefix}-email`}>{label}
          <input id={`${idPrefix}-email`} type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@school.org" autoComplete="email" disabled={disabled} />
        </label>
        <button type="button" className="btn small" onClick={() => { void send() }} disabled={disabled || busy || !isValidEmail(to)}>
          {busy ? 'Preparing…' : 'Email code'}
        </button>
        {email && (
          <a className="btn small secondary" href={mailtoHref(email)}>Open in mail app</a>
        )}
      </div>
      {error && <p role="alert" className="roles-error">{error}</p>}
    </div>
  )
}
