import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Home } from './Home'

afterEach(() => cleanup())

describe('Home welcome copy', () => {
  it('makes Kids sign in easy to find, next to grown-up sign in', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Kids sign in' })).toHaveAttribute('href', '/kids')
    expect(screen.getByRole('link', { name: 'Grown-up sign in' })).toHaveAttribute('href', '/login')
  })
})


describe('Home footer (Bloom)', () => {
  it('is just the "Bloom" label and one whole-line SupportNow link; no old paragraph or tax text', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    const foot = screen.getByRole('contentinfo')
    expect(within(foot).getByRole('heading', { level: 2 })).toHaveTextContent(/^Bloom$/)
    expect(screen.queryByRole('heading', { name: 'Part of Bloom' })).toBeNull()
    expect(foot).not.toHaveTextContent(/front door to/i)
    expect(foot).not.toHaveTextContent(/tax-deductible/i)
    expect(foot.querySelectorAll('p')).toHaveLength(1)
    const links = within(foot).getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveTextContent(/^Support finishing the app for the Bloom Down Syndrome and Autism Bridge Foundation Academy$/)
    expect(links[0]).toHaveAttribute('href', 'https://www.supportnow.org/special-needs-app-development')
    expect(links[0]).toHaveAttribute('target', '_blank')
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('Home front hero logo', () => {
  it('shows the Bloom With Me watercolor logo as the hero heading without duplicate plain text below it', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    const heading = screen.getByRole('heading', { level: 1, name: 'Bloom With Me' })
    const logo = within(heading).getByRole('img', { name: 'Bloom With Me' })
    expect(logo).toHaveAttribute('src', '/bloom-logo.webp')
    expect(heading.textContent?.trim()).toBe('')
  })
})
