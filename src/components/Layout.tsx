import { NavLink, Link } from 'react-router-dom'
import type { ReactNode } from 'react'

export interface NavItem { to: string; label: string }

export function Layout({ nav, children, right }: { nav: NavItem[]; children: ReactNode; right?: ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="app-header">
        <Link to="/" className="brand" aria-label="Bloom With Me home">
          <img src="/favicon.svg" alt="" />
          <span>Bloom With Me</span>
        </Link>
        <nav className="app-nav" aria-label="Main">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}>{n.label}</NavLink>
          ))}
        </nav>
        {right}
      </header>
      <main id="main">{children}</main>
    </>
  )
}
