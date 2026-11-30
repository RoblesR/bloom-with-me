import { Route, Routes } from 'react-router-dom'
import { Layout, type NavItem } from './components/Layout'
import { Home } from './pages/Home'

const nav: NavItem[] = [{ to: '/', label: 'Home' }]

export default function App() {
  return (
    <Layout nav={nav}>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </Layout>
  )
}
