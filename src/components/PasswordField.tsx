import { useState, type InputHTMLAttributes } from 'react'

/** A password input with a show/hide button. The button never submits a form. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  id,
  ...rest
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  id?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'autoComplete' | 'id'>) {
  const [show, setShow] = useState(false)
  return (
    <label>
      {label}
      <span className="password-field">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...rest}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          onClick={() => setShow((v) => !v)}
        >
          <span aria-hidden="true">{show ? <EyeOff /> : <Eye />}</span>
        </button>
      </span>
    </label>
  )
}

function Eye() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}
function EyeOff() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
      <path d="M9.9 5.1A11 11 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.2 4.4" />
      <path d="M6.1 6.1C3.5 8 2 12 2 12s3.5 7 10 7a11 11 0 0 0 4.1-.8" />
    </svg>
  )
}
