import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Layout, type NavItem } from './components/Layout'
import { Home } from './pages/Home'
import { Board } from './pages/Board'
import { Trace } from './pages/Trace'
import { SignLibrary } from './pages/SignLibrary'
import { CurrentChildContext } from './lib/profile/CurrentChild'
import type { ChildProfile } from './lib/profile/types'

const nav: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/board', label: 'Talk board' },
  { to: '/trace', label: 'Trace & sign' },
  { to: '/signs', label: 'Sign library' },
]

export default function App() {
  const [child, setChild] = useState<ChildProfile | null>(null)
  return (
    <CurrentChildContext.Provider value={{ child, setChild }}>
      <Layout nav={nav}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/board" element={<Board />} />
          <Route path="/trace" element={<Trace />} />
          <Route path="/signs" element={<SignLibrary />} />
        </Routes>
      </Layout>
    </CurrentChildContext.Provider>
  )
}
