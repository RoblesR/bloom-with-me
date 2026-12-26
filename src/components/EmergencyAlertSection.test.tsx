import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SessionContext } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { emergencyAlertKey, setEmergencyCode } from '../lib/safety/emergencyAlert'
import { Settings } from '../pages/Settings'

const adult = { id: 'p1', email: 'grownup@example.com', createdAt: 1 }
const child = { id: 'c1', parentId: 'p1', name: 'Jayden', sex: 'boy' as const, createdAt: 1 }

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function ui(parent: typeof adult | null = adult) {
  return render(
    <SessionContext.Provider value={{ parent, setParent: () => {}, isAdmin: !!parent, signOut: async () => {} }}>
      <CurrentChildContext.Provider value={{ child, setChild: () => {} }}>
        <MemoryRouter><Settings /></MemoryRouter>
      </CurrentChildContext.Provider>
    </SessionContext.Provider>,
  )
}

describe('Emergency Alert in Settings', () => {
  it('shows the section for a signed-in grown-up, right after Your account', () => {
    ui()
    const section = screen.getByRole('region', { name: 'Emergency Alert (Missing Child)' })
    expect(screen.getByRole('region', { name: 'Account' }).nextElementSibling).toBe(section)
    expect(within(section).getByLabelText(/Secret code \(4–8/)).toBeInTheDocument()
  })

  it('is hidden when no grown-up is signed in', () => {
    ui(null)
    expect(screen.queryByRole('region', { name: 'Emergency Alert (Missing Child)' })).toBeNull()
  })

  it('validates the code, saves it, then triggers with the code and clears the alert', async () => {
    ui()
    fireEvent.change(screen.getByLabelText(/Secret code \(4–8/), { target: { value: 'ab' } })
    fireEvent.change(screen.getByLabelText('Type the code again'), { target: { value: 'ab' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save secret code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/4 to 8/)

    fireEvent.change(screen.getByLabelText(/Secret code \(4–8/), { target: { value: 'bloom7' } })
    fireEvent.change(screen.getByLabelText('Type the code again'), { target: { value: 'bloom7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save secret code' }))
    const trigger = await screen.findByLabelText('Trigger emergency alert')
    expect(screen.getByLabelText("Child's name (optional)")).toHaveValue('Jayden')
    expect(within(trigger).queryByRole('button', { name: /Use Fingerprint/ })).toBeNull()

    fireEvent.change(within(trigger).getByLabelText('Secret code'), { target: { value: 'nope' } })
    fireEvent.click(within(trigger).getByRole('button', { name: 'Trigger Emergency Alert' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not right/)

    fireEvent.change(within(trigger).getByLabelText('Secret code'), { target: { value: 'bloom7' } })
    fireEvent.click(within(trigger).getByRole('button', { name: 'Trigger Emergency Alert' }))
    const alert = await screen.findByRole('alert', { name: 'Active missing child alert' })
    expect(within(alert).getByText('Jayden')).toBeInTheDocument()
    expect(within(alert).getByRole('link', { name: 'Call 911' })).toHaveAttribute('href', 'tel:911')
    fireEvent.click(within(alert).getByRole('button', { name: 'Stand Down / Clear Alert' }))
    expect(screen.queryByRole('alert', { name: 'Active missing child alert' })).toBeNull()
  })

  it('shows Use Fingerprint first when enrolled, and it bypasses the code', async () => {
    await setEmergencyCode('p1', 'bloom7')
    const cfg = JSON.parse(localStorage.getItem(emergencyAlertKey('p1'))!)
    localStorage.setItem(emergencyAlertKey('p1'), JSON.stringify({ ...cfg, fingerprintCredentialId: 'AQID' }))
    const get = vi.fn(async () => ({ type: 'public-key' }))
    vi.stubGlobal('PublicKeyCredential', { isUserVerifyingPlatformAuthenticatorAvailable: async () => true })
    Object.defineProperty(navigator, 'credentials', { value: { create: vi.fn(), get }, configurable: true })
    ui()
    const trigger = await screen.findByLabelText('Trigger emergency alert')
    const buttons = within(trigger).getAllByRole('button').map((b) => b.textContent)
    expect(buttons.indexOf('Use Fingerprint (Forgot Code)')).toBeLessThan(buttons.indexOf('Trigger Emergency Alert'))
    fireEvent.click(within(trigger).getByRole('button', { name: 'Use Fingerprint (Forgot Code)' }))
    await waitFor(() => expect(screen.getByRole('alert', { name: 'Active missing child alert' })).toBeInTheDocument())
    expect(get).toHaveBeenCalledTimes(1)
  })
})
