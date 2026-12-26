import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { type ReactNode } from 'react'
import { Layout, type NavItem } from './Layout'
import { TopBarTools } from './TopBar'

afterEach(() => cleanup())

const NAV: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/board', label: 'Talk board' },
  { to: '/trace', label: 'Trace & sign' },
  { to: '/homework', label: 'Homework' },
  { to: '/signers', label: 'Signers' },
  { to: '/profiles', label: 'Children' },
  { to: '/review', label: 'Review' },
  { to: '/settings', label: 'Settings' },
  { to: '/classroom', label: 'Classroom' },
  { to: '/signs', label: 'Upload ASL clip' },
]

function App({ right }: { right?: ReactNode } = {}) {
  return (
    <MemoryRouter>
      <Layout nav={NAV} right={right ?? <button type="button">Grown-up sign in</button>}>
        <TopBarTools><button type="button">Clear</button></TopBarTools>
        <p>Welcome to the writing area</p>
      </Layout>
    </MemoryRouter>
  )
}

describe('compact top bar structure', () => {
  it('keeps primary nav, language chips, the keyboard, and page tools in the header', () => {
    render(<App />)
    const header = document.querySelector('header.topbar') as HTMLElement
    expect(header).toBeTruthy()
    expect(header).toContainElement(screen.getByRole('link', { name: 'Home' }))
    expect(header).toContainElement(screen.getByRole('link', { name: 'Talk board' }))
    expect(header).toContainElement(screen.getByRole('link', { name: 'Trace & sign' }))
    expect(header).toContainElement(screen.getByRole('link', { name: 'Homework' }))
    expect(header).toContainElement(screen.getByRole('link', { name: 'Signers' }))
    expect(header).toContainElement(screen.getByRole('button', { name: /type a phrase/i }))
    expect(header).toContainElement(screen.getByRole('button', { name: 'Clear' }))
    expect(header.querySelector('.lang-picker')).toBeTruthy()
    expect(document.getElementById('main')).toHaveTextContent('Welcome to the writing area')
    expect(document.getElementById('main')!.contains(header)).toBe(false)
  })

  it('puts secondary pages and the account cluster behind More, without removing them from the document', () => {
    render(<App />)
    const more = screen.getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull()
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    const panel = screen.getByRole('region', { name: 'More' })
    expect(document.querySelector('header.topbar')).toContainElement(panel)
    const inMore = within(panel)
    expect(inMore.getByRole('link', { name: 'Children' })).toBeTruthy()
    expect(inMore.getByRole('link', { name: 'Settings' })).toBeTruthy()
    expect(inMore.getByRole('link', { name: 'Classroom' })).toBeTruthy()
    expect(inMore.getByRole('button', { name: 'Grown-up sign in' })).toBeTruthy()
    expect(document.getElementById('main')!.contains(inMore.getByRole('button', { name: 'Grown-up sign in' }))).toBe(false)
  })

  it('hides the bar on short-landscape scroll and brings it back with one tap', () => {
    const orig = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: q.includes('max-height: 500px') && q.includes('landscape'),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    })) as typeof window.matchMedia
    const { container, unmount } = render(<App />)
    const main = container.querySelector('#main') as HTMLElement
    const header = container.querySelector('header.topbar') as HTMLElement
    Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => 80 })
    fireEvent.scroll(main)
    expect(header).toHaveClass('is-away')
    const reveal = screen.getByRole('button', { name: 'Show menu' })
    fireEvent.click(reveal)
    expect(header).not.toHaveClass('is-away')
    window.matchMedia = orig
    unmount()
  })
})
