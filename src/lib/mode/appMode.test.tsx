import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MODE_KEY, getAppMode, navForMode, setAppMode, isSchoolOnly } from './appMode'
import { ModeToggle } from '../../components/ModeToggle'
import { Sideboard } from '../../components/Sideboard'
import { Home } from '../../pages/Home'
import { SessionContext, type SessionValue } from '../auth/Session'

const teacher = { id: 't1', email: 't@school.org', createdAt: 1 } as SessionValue['parent']
const session = (parent: SessionValue['parent'] = teacher): SessionValue => ({ parent, setParent: () => {}, isAdmin: false, isTeacher: !!parent, signOut: async () => {} })
beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

const nav = [{ to: '/' }, { to: '/board' }, { to: '/trace' }, { to: '/homework' }, { to: '/signers' }, { to: '/classroom' }, { to: '/staff' }, { to: '/profiles' }]

describe('Home | School mode', () => {
  it('defaults to School (the whole app) and remembers the last setting on this device', () => {
    expect(getAppMode()).toBe('school')
    setAppMode('home')
    expect(localStorage.getItem(MODE_KEY)).toBe('home')
    expect(getAppMode()).toBe('home')
    setAppMode('school')
    expect(getAppMode()).toBe('school')
  })
  it('Home hides tracing, homework and classroom/staff pages; School shows everything', () => {
    expect(navForMode(nav, 'home').map((n) => n.to)).toEqual(['/', '/board', '/signers', '/profiles'])
    expect(navForMode(nav, 'school')).toHaveLength(nav.length)
    expect(isSchoolOnly('/homework')).toBe(true)
    expect(isSchoolOnly('/classroom/abc/screen')).toBe(true)
    expect(isSchoolOnly('/board')).toBe(false)
  })
  it('the home page offers Trace and sign only in School mode', () => {
    const view = () => render(<MemoryRouter><Home /></MemoryRouter>)
    setAppMode('home'); view()
    expect(screen.queryByRole('link', { name: 'Trace and sign' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Open the talk board' })).toBeInTheDocument()
    cleanup(); setAppMode('school'); view()
    expect(screen.getByRole('link', { name: 'Trace and sign' })).toBeInTheDocument()
  })
  it('the Talk board side keyboard keeps Text to talk in both modes, but Text to assignment only in School mode', () => {
    const view = () => render(<MemoryRouter><SessionContext.Provider value={session()}><Sideboard onSubmit={() => {}} /></SessionContext.Provider></MemoryRouter>)
    setAppMode('home'); view()
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.queryByTestId('text-to-assignment')).toBeNull()
    cleanup(); setAppMode('school'); view()
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.getByTestId('text-to-assignment')).toBeInTheDocument()
  })
})

describe('the mode switch', () => {
  const gateAnswer = () => { const [, a, b] = /what is (\d+) × (\d+)\?/.exec(screen.getByText(/what is \d+ × \d+\?/).textContent!)!; return String(Number(a) * Number(b)) }
  it('flipping needs the grown-up question; a wrong answer changes nothing; a right one switches and persists', () => {
    render(<ModeToggle />)
    expect(screen.getByRole('button', { name: 'School' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    expect(screen.getByText(/grown-ups only/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(getAppMode()).toBe('school')
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: gateAnswer() } })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Continue' })) })
    expect(getAppMode()).toBe('home')
    expect(localStorage.getItem(MODE_KEY)).toBe('home')
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('cancelling the question leaves the mode as it was', () => {
    render(<ModeToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(getAppMode()).toBe('school')
  })
})
