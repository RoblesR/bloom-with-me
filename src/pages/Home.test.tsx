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

