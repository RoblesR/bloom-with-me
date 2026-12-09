import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Home } from './Home'

afterEach(() => cleanup())

describe('Home welcome copy', () => {
  it('says the app is free for people who join the Bloom program, and that schools outside it pay for access', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    const card = screen.getByRole('heading', { name: 'Part of Bloom' }).closest('section')!
    expect(card).toHaveTextContent(/free for people who join the bloom program/i)
    expect(card).toHaveTextContent(/schools outside the program pay for access/i)
    expect(card).not.toHaveTextContent(/free for participating schools and families/i)
    expect(card).not.toHaveTextContent(/free for families in the bloom program/i)
    expect(card).not.toHaveTextContent(/free for participating families/i)
  })

  it('makes Kids sign in easy to find, next to grown-up sign in', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Kids sign in' })).toHaveAttribute('href', '/kids')
    expect(screen.getByRole('link', { name: 'Grown-up sign in' })).toHaveAttribute('href', '/login')
  })
})


describe('Home donate link', () => {
  it('adds a one-tap SupportNow donate link after the unchanged Part of Bloom text', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    const card = screen.getByRole('heading', { name: 'Part of Bloom' }).closest('section')!
    expect(card).toHaveTextContent(/free for people who join the bloom program/i)
    expect(card).toHaveTextContent('Donate to help fully develop Bloom With Me and publish it in the app store, for the Bloom With Me, Down Syndrome and Autism Bridge Foundation Academy. Donations are not tax-deductible.')
    const link = screen.getByRole('link', { name: 'Donate on SupportNow' })
    expect(link).toHaveAttribute('href', 'https://www.supportnow.org/special-needs-app-development')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    const paras = card.querySelectorAll('p')
    expect(paras[paras.length - 1]).toContainElement(link)
  })
})
