import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SessionContext } from '../lib/auth/Session'
import { Login } from './Login'

afterEach(() => cleanup())

const ui = () => render(
  <SessionContext.Provider value={{ parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }}>
    <MemoryRouter><Login /></MemoryRouter>
  </SessionContext.Provider>,
)

describe('sign-in page roles', () => {
  it('offers I\'m a kid as a clear third option, with no email required to take it', () => {
    ui()
    const kids = screen.getByRole('link', { name: /i.m a kid/i })
    expect(kids).toHaveAttribute('href', '/kids')
    expect(kids).toHaveTextContent(/don't need an email/i)
    expect(screen.getByRole('radio', { name: 'Parent or family' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Teacher, BII or staff' })).toBeInTheDocument()
    expect(screen.queryByText(/kids don't sign in here/i)).toBeNull()
  })
  it('offers an optional Your name field after email and before the send-code step', () => {
    ui()
    const email = screen.getByLabelText('Email')
    const name = screen.getByLabelText('Your name')
    expect(email.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(name).not.toBeRequired()
    expect(name).toHaveAttribute('maxLength', '80')
  })
})
