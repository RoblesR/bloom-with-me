import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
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

describe('Homework | School mode', () => {
  it('defaults to School (the whole app) and remembers the last setting on this device', () => {
    expect(getAppMode()).toBe('school')
    setAppMode('home')
    expect(localStorage.getItem(MODE_KEY)).toBe('home')
    expect(getAppMode()).toBe('home')
    setAppMode('school')
    expect(getAppMode()).toBe('school')
  })
  it('Homework keeps tracing, homework and classroom/staff pages: both modes show the whole app', () => {
    expect(navForMode(nav, 'home')).toHaveLength(nav.length)
    expect(navForMode(nav, 'school')).toHaveLength(nav.length)
    expect(isSchoolOnly('/homework')).toBe(false)
    expect(isSchoolOnly('/classroom/abc/screen')).toBe(false)
    expect(isSchoolOnly('/board')).toBe(false)
  })
  it('the home page offers Trace and sign in both modes', () => {
    const view = () => render(<MemoryRouter><Home /></MemoryRouter>)
    setAppMode('home'); view()
    expect(screen.getByRole('link', { name: 'Trace and sign' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the talk board' })).toBeInTheDocument()
    cleanup(); setAppMode('school'); view()
    expect(screen.getByRole('link', { name: 'Trace and sign' })).toBeInTheDocument()
  })
  it('the Talk board side keyboard keeps Text to talk and Text to assignment in both modes', () => {
    const view = () => render(<MemoryRouter><SessionContext.Provider value={session()}><Sideboard onSubmit={() => {}} /></SessionContext.Provider></MemoryRouter>)
    setAppMode('home'); view()
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.getByTestId('text-to-assignment')).toBeInTheDocument()
    cleanup(); setAppMode('school'); view()
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.getByTestId('text-to-assignment')).toBeInTheDocument()
  })
})

describe('the mode switch', () => {
  const gateAnswer = () => { const [, a, b] = /what is (\d+) × (\d+)\?/.exec(screen.getByText(/what is \d+ × \d+\?/).textContent!)!; return String(Number(a) * Number(b)) }
  it('flipping needs the grown-up question; a wrong answer changes nothing; a right one switches and persists', () => {
    render(<MemoryRouter><ModeToggle /></MemoryRouter>)
    expect(screen.getByRole('button', { name: 'School' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Homework' }))
    expect(screen.getByText(/grown-ups only/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(getAppMode()).toBe('school')
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: gateAnswer() } })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Continue' })) })
    expect(getAppMode()).toBe('home')
    expect(localStorage.getItem(MODE_KEY)).toBe('home')
    expect(screen.getByRole('button', { name: 'Homework' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('says Homework, never Home, so only the Home nav tab is called Home', () => {
    render(<MemoryRouter><ModeToggle /></MemoryRouter>)
    const group = screen.getByTestId('mode-toggle')
    expect(group).toHaveTextContent('Homework')
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull()
    expect(screen.getByRole('button', { name: 'School' })).toBeInTheDocument()
  })
  it('switching to Homework opens the Homework page (the child is home and ready for the assignments)', () => {
    const Where = () => <span data-testid="where">{useLocation().pathname}</span>
    render(<MemoryRouter initialEntries={['/board']}><ModeToggle /><Routes><Route path="*" element={<Where />} /></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Homework' }))
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: gateAnswer() } })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Continue' })) })
    expect(getAppMode()).toBe('home')
    expect(screen.getByTestId('where')).toHaveTextContent('/homework')
  })
  it('cancelling the question leaves the mode as it was', () => {
    render(<MemoryRouter><ModeToggle /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Homework' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(getAppMode()).toBe('school')
  })
})
