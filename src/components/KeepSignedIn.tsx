import { canPersistSession, keepSignedIn, setKeepSignedIn } from '../lib/auth/keepSignedIn'

/** "Keep me signed in on this device" (default ON). Saves the choice right away so the sign-in that follows uses it. */
export function KeepSignedIn({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="stack" style={{ gap: '.25rem' }}>
      <label className="row keep-signed-in" style={{ gap: '.5rem', alignItems: 'center' }}>
        <input type="checkbox" checked={value} onChange={(e) => { setKeepSignedIn(e.target.checked); onChange(e.target.checked) }} />
        <span>Keep me signed in on this device</span>
      </label>
      {!value && <p className="muted small-print">You'll be signed out when you close this tab.</p>}
      {value && !canPersistSession() && <p className="muted small-print" role="status">This browser is blocking storage (private mode?), so you'll need to sign in again after closing it.</p>}
    </div>
  )
}
export const initialKeep = keepSignedIn
