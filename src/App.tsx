import { useCallback, useEffect, useRef, useState } from 'react'
import { ForgotPassword } from './pages/ForgotPassword'
import { ResetPassword } from './pages/ResetPassword'
import { useT } from './lib/i18n/ui'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Layout, type NavItem } from './components/Layout'
import { ModeToggle } from './components/ModeToggle'
import { SharedLibraryPage } from './components/SharedCards'
import { isCreator } from './lib/board/creator'
import { navForMode, useAppMode } from './lib/mode/appMode'
import { Home } from './pages/Home'
import { Board } from './pages/Board'
import { Trace } from './pages/Trace'
import { SignLibrary } from './pages/SignLibrary'
import { Login } from './pages/Login'
import { SignerLogin } from './pages/SignerLogin'
import { KidsSignIn } from './pages/KidsSignIn'
import { Profiles } from './pages/Profiles'
import { MyAvatar } from './pages/MyAvatar'
import { Review } from './pages/Review'
import { MeetSigners } from './pages/MeetSigners'
import { Flashcards } from './pages/Flashcards'
import { SignersAdmin } from './pages/SignersAdmin'
import { Payouts } from './pages/Payouts'
import { Settings } from './pages/Settings'
import { Homework } from './pages/Homework'
import { ClassroomDashboard } from './pages/ClassroomDashboard'
import { BigScreen } from './pages/BigScreen'
import { StaffDashboard } from './pages/StaffDashboard'
import { ParentProgress } from './pages/ParentProgress'
import { canOpenStaff } from './lib/roles/work'
import type { MyRoles } from './lib/roles/types'
import { CurrentChildContext } from './lib/profile/CurrentChild'
import { SessionContext } from './lib/auth/Session'
import type { ParentAccount } from './lib/auth/auth'
import { auth, checkAdmin, checkRoles, checkSigner, checkTeacher, setCurrentUser, cloudConfigured, onPulled, onSyncStatus, startFamilySync, startPublicSync, stopFamilySync } from './lib/cloud/cloud'
import type { SyncStatus } from './lib/cloud/syncedStore'
import { greeting, listChildren } from './lib/profile/children'
import { listDeviceChildren } from './lib/profile/kidSignIn'
import type { ChildProfile } from './lib/profile/types'
import { forgetLoginKind, lastLoginKind, rememberLoginKind } from './lib/auth/keepSignedIn'
import { clearClipResume } from './lib/sign/clipAccess'

/** Pages that need a sign-in. While the saved session is still being restored they show "Checking…" instead of flashing the login. */
const GATED = /^\/(profiles|review|settings|staff|family|classroom|signs|admin)(\/|$)/
/** A check that must not run more than this often on wake/focus. */
const ROLE_RECHECK_MS = 5 * 60_000

const nav: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/board', label: 'Talk board' },
  { to: '/trace', label: 'Trace & sign' },
  { to: '/homework', label: 'Homework' },
  { to: '/signers', label: 'Meet our signers' },
  { to: '/my-avatar', label: 'My signer' },
]
const parentNav: NavItem[] = [
  { to: '/profiles', label: 'Children' },
  { to: '/review', label: 'Review' },
  { to: '/settings', label: 'Settings' },
  { to: '/family', label: "My child's progress" },
]
const adminNav: NavItem[] = [
  { to: '/signs', label: 'Sign library' },
  { to: '/admin/signers', label: 'Signers admin' },
]

/** Home mode has no tracing, homework or classroom pages; this stands in for them (a grown-up can switch to School mode in the header). */
function SchoolOnly({ children }: { children: React.ReactNode }) {
  const mode = useAppMode()
  if (mode === 'school') return <>{children}</>
  return (
    <div className="card stack" role="status" data-testid="school-only">
      <h1>This is for School mode</h1>
      <p>Tracing, homework and classroom tools are in School mode. A grown-up can switch with the Home | School switch at the top.</p>
      <Link className="btn" to="/board">Open the talk board</Link>
    </div>
  )
}

const SYNC_LABEL: Record<SyncStatus, string> = {
  'local-only': 'Demo mode · this device only', idle: 'Cloud ready', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline · will sync later', error: 'Sync problem · will retry',
}

function TeacherOnly({ isTeacher, parent, children }: { isTeacher: boolean | null; parent: ParentAccount | null; children: React.ReactNode }) {
  if (!parent) return <Login />
  if (isTeacher === null) return <p>Checking your classroom access…</p>
  if (!isTeacher) return <div className="card stack"><h1>Teachers only</h1><p>Classroom mode is for teacher accounts. Ask the Bloom team to add you as a teacher. Parents: add your child to a class from the Children page.</p></div>
  return <>{children}</>
}

function AdminOnly({ isAdmin, ready, parent, children }: { isAdmin: boolean; ready: boolean; parent: ParentAccount | null; children: React.ReactNode }) {
  if (!parent) return <Login />
  if (!ready) return <p role="status">Checking your access…</p>
  if (!isAdmin) return <div className="card stack"><h1>Bloom team only</h1><p>This page is for Bloom admins.</p></div>
  return <>{children}</>
}

export default function App() {
  const t = useT()
  const [parent, setParentState] = useState<ParentAccount | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isSigner, setIsSigner] = useState(false)
  const [isTeacher, setIsTeacher] = useState<boolean | null>(null)
  const [roles, setRoles] = useState<MyRoles | null>(null)
  /** False until the saved session has been looked up on start, and until the admin/signer check finishes for the current person. */
  const [restoring, setRestoring] = useState(true)
  const [rolesReady, setRolesReady] = useState(false)
  const [rolesTick, setRolesTick] = useState(0)
  const lastRoleCheck = useRef(0)
  const location = useLocation()
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  const here = useRef('/')
  here.current = location.pathname + location.search
  const parentRef = useRef<ParentAccount | null>(null)
  parentRef.current = parent // kept current on every render; sign-out and expiry clear it first, before the state catches up
  const signingOut = useRef(false)
  /** Bumped by every sign-out, so a role check that was still running can never write state for the person who just left. */
  const epoch = useRef(0)
  const kiosk = /^\/classroom\/[^/]+\/screen/.test(location.pathname)
  const [child, setChild] = useState<ChildProfile | null>(null)
  const [sync, setSync] = useState<SyncStatus>('local-only')
  const [dataVersion, setDataVersion] = useState(0)

  useEffect(() => onSyncStatus((s) => setSync(s)), [])
  useEffect(() => onPulled(() => setDataVersion((v) => v + 1)), [])

  const setParent = useCallback((p: ParentAccount | null) => {
    setParentState((prev) => (prev?.id === p?.id ? prev : p))
  }, [])

  /** The session ended on its own (expired, refresh failed, signed out elsewhere): say so, then return here after sign-in. */
  const sessionEnded = useCallback(() => {
    if (!parentRef.current || signingOut.current) return
    parentRef.current = null
    setParentState(null)
    const base = lastLoginKind() === 'signer' ? '/signer/login' : '/login'
    const onLogin = /^\/(login|signer\/login|kids)(\?|$)/.test(here.current)
    const qs = new URLSearchParams({ reason: 'expired' })
    if (!onLogin && here.current !== '/') qs.set('next', here.current)
    navigateRef.current(`${base}?${qs}`, { replace: true })
  }, [])

  // Session: restore on load (gated pages wait for this), follow changes (tapping the email link, token refresh, sign-out elsewhere).
  useEffect(() => {
    let alive = true
    auth.current().then((p) => { if (alive) setParent(p) }).catch(() => {}).finally(() => { if (alive) setRestoring(false) })
    startPublicSync()
    const off = auth.onChange?.((p) => { if (p) setParent(p); else sessionEnded() })
    // A "reset your password" link may land on any page: go to the reset screen.
    const offRecovery = auth.onRecovery?.(() => navigateRef.current('/reset-password', { replace: true }))
    return () => { alive = false; off?.(); offRecovery?.() }
  }, [setParent, sessionEnded])

  // Wake from sleep / come back to the tab / back online: refresh the session, re-check roles now and then. Offline never signs anyone out.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState === 'hidden' || !parentRef.current || signingOut.current) return
      try {
        const p = await (auth.refresh ? auth.refresh() : auth.current())
        if (!p) sessionEnded()
        else if (Date.now() - lastRoleCheck.current > ROLE_RECHECK_MS) setRolesTick((t) => t + 1)
      } catch { /* offline or a hiccup: keep the saved sign-in and try again next time */ }
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); window.removeEventListener('online', check) }
  }, [sessionEnded])

  // When the signed-in parent changes: admin check + family sync.
  useEffect(() => {
    let alive = true
    const myEpoch = epoch.current
    // A sign-out may already be under way while this effect was still queued: do nothing for the person who just left.
    if (parent && parentRef.current !== parent) return
    setCurrentUser(parent?.id ?? null)
    if (!parent) { setIsAdmin(false); setIsSigner(false); setIsTeacher(false); setRoles(null); setRolesReady(false); lastRoleCheck.current = 0; return }
    if (rolesTick === 0) { setRolesReady(false); setIsTeacher(null) }
    checkTeacher(parent).then((t) => { if (alive) setIsTeacher(t) })
    checkRoles(parent).then((r) => { if (alive) setRoles(r) })
    Promise.all([checkAdmin(parent), checkSigner(parent)]).then(async ([admin, signer]) => {
            if (!alive || epoch.current !== myEpoch || parentRef.current !== parent) return
      setIsAdmin(admin)
      setIsSigner(signer)
      setRolesReady(true)
      lastRoleCheck.current = Date.now()
      if (cloudConfigured) { if (signer && !admin) rememberLoginKind('signer'); else rememberLoginKind('grownup') }
      await startFamilySync(parent, admin, signer)
    })
    return () => { alive = false }
  }, [parent, rolesTick])

  useEffect(() => {
    const saved = localStorage.getItem('bloom:childId')
    if (!parent) {
      // A kid can stay signed in on this device after picking their picture, even with no grown-up session.
      if (!saved) { setChild(null); return }
      listDeviceChildren().then((cs) => setChild(cs.find((c) => c.id === saved) ?? null))
      return
    }
    listChildren(parent.id).then((cs) => setChild(cs.find((c) => c.id === saved) ?? null))
  }, [parent, dataVersion])

  const signOut = useCallback(async () => {
    // Fully end this device's session: the saved token, the admin/signer/teacher/staff state, synced family data and resume points.
    signingOut.current = true
    try {
      try { await stopFamilySync() } catch { /* keep going: the session must still end */ }
      try { await auth.signOut() } catch { /* the backend clears local storage itself */ }
      localStorage.removeItem('bloom:childId')
      clearClipResume()
      forgetLoginKind()
      epoch.current += 1
      parentRef.current = null
      setCurrentUser(null)
      setChild(null)
      setIsAdmin(false); setIsSigner(false); setIsTeacher(false); setRoles(null); setRolesReady(false)
      setParentState(null)
    } finally { signingOut.current = false }
  }, [])

  const right = (
    <div className="row" style={{ gap: '.5rem' }}>
      <span className="badge" role="status" aria-live="polite" title={cloudConfigured ? 'Cloud sync status' : 'Supabase not configured'}>{SYNC_LABEL[sync]}</span>
      {parent ? (
        <>
          <ModeToggle />
          {child
            ? <Link to="/profiles" className="greeting" aria-label={`${greeting(child.name)}. Switch child`}>{greeting(child.name)}</Link>
            : <Link to="/profiles" className="btn small secondary">{t("Who's here?")}</Link>}
          <button type="button" className="btn small secondary sign-out-btn" onClick={() => { void signOut().then(() => navigate('/')) }}>{t('Sign out')}</button>
        </>
      ) : (
        <>
          <Link to="/kids" className="btn small">{t('Kids sign in')}</Link>
          <Link to="/login" className="btn small secondary">{t('Grown-up sign in')}</Link>
        </>
      )}
    </div>
  )

  const isStaff = canOpenStaff(roles)
  const mode = useAppMode()
  const items = navForMode([...nav, ...(parent ? parentNav : []), ...(isTeacher === true ? [{ to: '/classroom', label: 'Classroom' }] : []), ...(isStaff ? [{ to: '/staff', label: 'Staff dashboard' }] : []), ...(isAdmin ? adminNav : []), ...(isCreator(parent) ? [{ to: '/shared-cards', label: 'Shared cards' }] : [])], mode)

  return (
    <SessionContext.Provider value={{ parent, setParent, isAdmin, isSigner, isStaff, isTeacher: isTeacher === true, signOut }}>
      <CurrentChildContext.Provider value={{ child, setChild }}>
        <Layout nav={items} right={right} kiosk={kiosk}>
          {restoring && GATED.test(location.pathname)
            ? <p role="status">Checking your sign-in…</p>
            : <Routes key={dataVersion}>
            <Route path="/" element={<Home />} />
            <Route path="/board" element={<Board />} />
            <Route path="/trace" element={<SchoolOnly><Trace /></SchoolOnly>} />
            <Route path="/homework" element={<SchoolOnly><Homework /></SchoolOnly>} />
            <Route path="/login" element={<Login />} />
            <Route path="/signer/login" element={<SignerLogin />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/kids" element={<KidsSignIn />} />
            <Route path="/profiles" element={<Profiles />} />
            <Route path="/my-avatar" element={<MyAvatar />} />
            <Route path="/signers" element={<MeetSigners />} />
            <Route path="/signers/:signerId/sessions/:sessionId" element={<Flashcards />} />
            <Route path="/review" element={parent ? <Review /> : <Login />} />
            <Route path="/settings" element={parent ? <Settings /> : <Login />} />
            <Route path="/shared-cards" element={parent ? <SharedLibraryPage /> : <Login />} />
            <Route path="/classroom" element={<SchoolOnly><TeacherOnly isTeacher={isTeacher} parent={parent}><ClassroomDashboard /></TeacherOnly></SchoolOnly>} />
            <Route path="/classroom/:classroomId/screen" element={<TeacherOnly isTeacher={isTeacher} parent={parent}><BigScreen /></TeacherOnly>} />
            <Route path="/staff" element={<SchoolOnly>{parent ? <StaffDashboard /> : <Login />}</SchoolOnly>} />
            <Route path="/family" element={parent ? <ParentProgress /> : <Login />} />
            <Route path="/signs" element={<AdminOnly isAdmin={isAdmin} ready={rolesReady} parent={parent}><SignLibrary /></AdminOnly>} />
            <Route path="/admin/signers" element={<AdminOnly isAdmin={isAdmin} ready={rolesReady} parent={parent}><SignersAdmin /></AdminOnly>} />
            <Route path="/admin/payouts" element={<AdminOnly isAdmin={isAdmin} ready={rolesReady} parent={parent}><Payouts /></AdminOnly>} />
          </Routes>}
        </Layout>
      </CurrentChildContext.Provider>
    </SessionContext.Provider>
  )
}
