import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { MagicLinkRequest } from '../lib/auth/auth'
import { auth, cloudConfigured } from '../lib/cloud/cloud'
import { useSession } from '../lib/auth/Session'
import { KidIcon } from '../components/KidIcon'
import { safeNext } from '../lib/auth/next'
import { peekClipResume } from '../lib/sign/clipAccess'
import { KeepSignedIn } from '../components/KeepSignedIn'
import { PasswordField } from '../components/PasswordField'
import { rememberLoginKind, setKeepSignedIn } from '../lib/auth/keepSignedIn'
import { useT } from '../lib/i18n/ui'
import { AslNotice } from '../components/AslNotice'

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

type SignInAs = 'family' | 'staff'
const AS_KEY = 'bloom:signin-as'
const readAs = (): SignInAs => { try { return localStorage.getItem(AS_KEY) === 'staff' ? 'staff' : 'family' } catch { return 'family' } }
/** Where to land after signing in: staff go to their dashboard, families to their children. */
export const afterSignIn = (as: SignInAs = readAs()) => (as === 'staff' ? '/staff' : '/profiles')

/** A short role label for the signed-in card. Admin wins over staff or signer. */
export function accountRole(s: { isAdmin?: boolean; isStaff?: boolean; isSigner?: boolean }): string {
  if (s.isAdmin) return 'admin'
  if (s.isStaff) return 'staff'
  if (s.isSigner) return 'signer'
  return 'parent'
}

export function Login() {
  const t = useT()
  const { parent, setParent, signOut, isAdmin, isStaff, isSigner } = useSession()
  const [as, setAsState] = useState<SignInAs>(readAs)
  const setAs = (a: SignInAs) => { setAsState(a); try { localStorage.setItem(AS_KEY, a) } catch { /* private mode */ } }
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [how, setHow] = useState<'code' | 'password'>(() => {
    const h = params.get('how')
    return h === 'password' || h === 'login' ? 'password' : 'code'
  })
  const [busy, setBusy] = useState(false)
  const [keep, setKeep] = useState(true)
  const [sent, setSent] = useState<MagicLinkRequest | null>(null)
  const [error, setError] = useState(params.get('error_description') ?? '')
  const token = params.get('token') // demo mode only
  /** Coming back from an expired session: return to the same word instead of the children page. */
  const next = safeNext(params.get('next'))
  const landing = () => next ?? afterSignIn()
  const codeInput = useRef<HTMLInputElement>(null)
  useEffect(() => { if (sent) codeInput.current?.focus() }, [sent])

  useEffect(() => {
    if (!token || auth.mode !== 'demo') return
    auth.verify(token).then((p) => { setParent(p); navigate(landing()) }).catch((e) => setError(friendly(e)))
  }, [token, setParent, navigate])

  useEffect(() => { if (parent && sent) navigate(landing()) }, [parent, sent, navigate]) // eslint-disable-line react-hooks/exhaustive-deps

  const role = accountRole({ isAdmin, isStaff, isSigner })
  const switchToParent = async () => {
    setAs('family')
    setHow('password')
    await signOut()
  }

  if (parent) return (
    <div className="card stack">
      <h1>{t("You're signed in")}</h1>
      <p>You're signed in as <strong>{parent.email}</strong> ({role}). No need to type a code.</p>
      <DemoModeNotice />
      <div className="row">
        {(next ?? peekClipResume()?.path) && <Link className="btn" to={(next ?? peekClipResume()?.path)!}>Back to the word</Link>}
        <Link className="btn secondary" to="/kids">{t('Kids sign in')}</Link>
        {isStaff && <Link className="btn" to="/staff">{t('Open staff dashboard')}</Link>}
        <Link className={`btn ${isStaff ? 'secondary' : ''}`} to="/profiles">{t('Choose a child')}</Link>
        <Link className="btn secondary" to="/family">{t("My child's progress")}</Link>
        <button type="button" className="btn secondary" onClick={() => { void signOut() }}>{t('Sign out')}</button>
        <button type="button" className="btn" onClick={() => { void switchToParent() }}>{t('Switch account / sign in as a parent')}</button>
      </div>
    </div>
  )

  return (
    <div className="card stack signin-page" style={{ maxWidth: 720 }}>
      <h1>{t('Who is signing in?')}</h1>
      <DemoModeNotice />
      <Link to="/kids" className="signin-kid">
        <KidIcon size={112} />
        <span className="signin-kid-copy">
          <span className="signin-kid-label">{t("I'm a kid")}</span>
          <span className="muted">{t("Tap your picture. You don't need an email.")}</span>
        </span>
      </Link>
      <AslNotice />
      <h2 className="signin-grownup-heading">{t('Grown-ups')}</h2>
      <div className="row signin-grownup-roles" role="radiogroup" aria-label="I'm signing in as">
        <button type="button" role="radio" aria-checked={as === 'family'} className={`btn ${as === 'family' ? '' : 'secondary'}`} onClick={() => setAs('family')}>{t('Parent or family')}</button>
        <button type="button" role="radio" aria-checked={as === 'staff'} className={`btn ${as === 'staff' ? '' : 'secondary'}`} onClick={() => setAs('staff')}>{t('Teacher, BII or staff')}</button>
      </div>
      {params.get('reason') === 'expired' && <p role="status" className="notice">Your sign-in expired, please sign in again.</p>}
      {auth.mode === 'supabase' && auth.signInWithPassword && (
        <div className="row signin-how" role="radiogroup" aria-label="How to sign in">
          <button type="button" role="radio" aria-checked={how === 'code'} className={`btn ${how === 'code' ? '' : 'secondary'}`} onClick={() => { setHow('code'); setError('') }}>{t('Email me a code')}</button>
          <button type="button" role="radio" aria-checked={how === 'password'} className={`btn ${how === 'password' ? '' : 'secondary'}`} onClick={() => { setHow('password'); setError('') }}>{t('Log in')}</button>
        </div>
      )}
      {how === 'password' ? (
        <>
          <p>Already have a password? Log in with your email and password.</p>
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault(); setError(''); setBusy(true)
            try {
              setKeepSignedIn(keep)
              const p = await auth.signInWithPassword!(email, password)
              rememberLoginKind('grownup')
              setParent(p); navigate(landing())
            } catch (err) { setError(friendly(err)) } finally { setBusy(false) }
          }}>
            <label>{t('Email')}<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <PasswordField label={t('Password')} autoComplete="current-password" value={password} onChange={setPassword} required />
            <p className="muted small-print" style={{ margin: 0 }}>{t('Email codes still work. A password just saves waiting for an email.')}</p>
            <KeepSignedIn value={keep} onChange={setKeep} />
            <button className="btn" type="submit" disabled={busy || !email || !password}>{t('Sign in')}</button>
          </form>
        </>
      ) : (<>
      <p>Enter your email and we'll email you a 6-digit code. Type it back on this screen. The email also has a link, if you'd rather tap that on this device. Already have a password? Choose <strong>Log in</strong> above.
        {as === 'staff' ? ' Staff access is turned on by a Bloom admin.' : ' Got a link code from your child\u2019s teacher? Enter it on My child\u2019s progress after you sign in.'}</p>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setError('')
        try { setKeepSignedIn(keep); setSent(await auth.requestMagicLink(email, name)) } catch (err) { setError(friendly(err)) }
      }}>
        <label>{t('Email')}<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>{t('Your name')}<input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
        <KeepSignedIn value={keep} onChange={setKeep} />
        <button className="btn" type="submit">{sent ? t('Send it again') : t('Email me a code')}</button>
      </form>
      </>)}
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700 }}>{error}{auth.requestPasswordReset && /did not match/.test(error) && <> <Link to={`/forgot-password?email=${encodeURIComponent(email)}`}>{t('Forgot password?')}</Link></>}</p>}
      {sent && auth.mode === 'supabase' && (
        <div className="stack notice" role="status">
          <p><strong>{t('Check your email for a 6-digit code and type it here.')}</strong> We sent it to {sent.email}.</p>
          <form className="row" onSubmit={async (e) => {
            e.preventDefault(); setError('')
            try { setParent(await auth.verify(code, sent.email, name)); navigate(landing()) } catch (err) { setError(friendly(err)) }
          }}>
            <label>{t('6-digit code')}<input ref={codeInput} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <button className="btn" type="submit" disabled={code.trim().length < 6}>{t('Sign in')}</button>
          </form>
          <p className="muted small-print">Or tap the link in the email on this device to sign in without typing the code.</p>
        </div>
      )}
      {auth.mode === 'supabase' && <p className="muted small-print"><Link to="/signer/login">Signer sign-in</Link></p>}
      {sent && auth.mode === 'demo' && sent.devLink && (
        <div className="notice" role="status">
          <p><strong>Demo mode:</strong> no email is sent. Use this simulated link to continue.</p>
          <Link className="btn" to={sent.devLink}>Open demo sign-in link</Link>
        </div>
      )}
    </div>
  )
}
