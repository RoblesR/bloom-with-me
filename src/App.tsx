import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { Layout, type NavItem } from './components/Layout'
import { Home } from './pages/Home'
import { Board } from './pages/Board'
import { Trace } from './pages/Trace'
import { SignLibrary } from './pages/SignLibrary'
import { Login } from './pages/Login'
import { Profiles } from './pages/Profiles'
import { Review } from './pages/Review'
import { MeetSigners } from './pages/MeetSigners'
import { Flashcards } from './pages/Flashcards'
import { SignersAdmin } from './pages/SignersAdmin'
import { Payouts } from './pages/Payouts'
import { Settings } from './pages/Settings'
import { Homework } from './pages/Homework'
import { CurrentChildContext } from './lib/profile/CurrentChild'
import { SessionContext } from './lib/auth/Session'
import { auth, type ParentAccount } from './lib/auth/auth'
import { greeting, listChildren } from './lib/profile/children'
import type { ChildProfile } from './lib/profile/types'

const nav: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/board', label: 'Talk board' },
  { to: '/trace', label: 'Trace & sign' },
  { to: '/homework', label: 'Homework' },
  { to: '/signers', label: 'Meet our signers' },
]
const grownUpNav: NavItem[] = [
  { to: '/profiles', label: 'Children' },
  { to: '/signs', label: 'Sign library' },
  { to: '/review', label: 'Review' },
  { to: '/admin/signers', label: 'Signers admin' },
  { to: '/settings', label: 'Settings' },
]

export default function App() {
  const [parent, setParent] = useState<ParentAccount | null>(null)
  const [child, setChild] = useState<ChildProfile | null>(null)

  useEffect(() => { auth.current().then(setParent) }, [])
  useEffect(() => {
    if (!parent) { setChild(null); return }
    const saved = localStorage.getItem('bloom:childId')
    listChildren(parent.id).then((cs) => setChild(cs.find((c) => c.id === saved) ?? null))
  }, [parent])

  const right = parent ? (
    child
      ? <Link to="/profiles" className="greeting" aria-label={`${greeting(child.name)}. Switch child`}>{greeting(child.name)}</Link>
      : <Link to="/profiles" className="btn small secondary">Who's here?</Link>
  ) : <Link to="/login" className="btn small secondary">Grown-up sign in</Link>

  return (
    <SessionContext.Provider value={{ parent, setParent }}>
      <CurrentChildContext.Provider value={{ child, setChild }}>
        <Layout nav={parent ? [...nav, ...grownUpNav] : nav} right={right}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/board" element={<Board />} />
            <Route path="/trace" element={<Trace />} />
            <Route path="/homework" element={<Homework />} />
            <Route path="/signs" element={parent ? <SignLibrary /> : <Login />} />
            <Route path="/login" element={<Login />} />
            <Route path="/profiles" element={<Profiles />} />
            <Route path="/signers" element={<MeetSigners />} />
            <Route path="/signers/:signerId/sessions/:sessionId" element={<Flashcards />} />
            <Route path="/admin/signers" element={parent ? <SignersAdmin /> : <Login />} />
            <Route path="/admin/payouts" element={parent ? <Payouts /> : <Login />} />
            <Route path="/settings" element={parent ? <Settings /> : <Login />} />
            <Route path="/review" element={parent ? <Review /> : <Login />} />
          </Routes>
        </Layout>
      </CurrentChildContext.Provider>
    </SessionContext.Provider>
  )
}
