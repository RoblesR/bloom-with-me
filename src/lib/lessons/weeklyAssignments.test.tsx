import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore, getStore } from '../storage/store'
import { SessionContext, type SessionValue } from '../auth/Session'
import { CurrentChildContext } from '../profile/CurrentChild'
import { TopBarSlot } from '../../components/TopBar'
import { Homework } from '../../pages/Homework'
import {
  addWeeks, copyToWeek, dayIdOf, emptyWeek, familyAssignmentsKey, getTodaysAssignment, getWeeklyAssignments, itemsForDay,
  mondayOf, saveFamilyAssignments, saveSchoolAssignments, schoolAssignmentsKey, setSameForWeek, type WeeklyAssignments,
} from './weeklyAssignments'

const adult = { id: 'p1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
function mount(session: Partial<SessionValue> = {}, path = '/homework') {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter initialEntries={[path]}><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: null, setChild: () => {} }}><Harness><Homework /></Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
}

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); window.history.replaceState({}, '', '/homework') })
afterEach(() => cleanup())

describe('weekly assignments model', () => {
  it('finds Monday of the week, including weekends', () => {
    expect(mondayOf(new Date(2026, 11, 19))).toBe('2026-12-14') // Saturday
    expect(mondayOf(new Date(2026, 11, 14))).toBe('2026-12-14')
    expect(mondayOf(new Date(2026, 11, 20))).toBe('2026-12-14') // Sunday
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04')
    expect(dayIdOf(new Date(2026, 11, 19))).toBeNull()
    expect(dayIdOf(new Date(2026, 11, 17))).toBe('thu')
  })

  it('same for whole week: every day gets the chosen day, and turning it off keeps a copy per day', () => {
    let p: WeeklyAssignments = { ...emptyWeek('2026-12-14'), days: { mon: [], tue: [{ kind: 'words', value: 'GRAPES' }] } }
    p = setSameForWeek(p, true, 'tue')
    expect(p.sameForWeek).toBe(true)
    for (const d of ['mon', 'tue', 'wed', 'thu', 'fri'] as const) expect(itemsForDay(p, d)).toEqual([{ kind: 'words', value: 'GRAPES' }])
    p = { ...p, schedule: 'mon-thu' }
    expect(itemsForDay(p, 'fri')).toEqual([])
    p = setSameForWeek(p, false)
    expect(p.sameForWeek).toBe(false)
    expect(p.days.wed).toEqual([{ kind: 'words', value: 'GRAPES' }])
  })

  it('family copy wins over the school copy; keys use existing sync scopes', async () => {
    expect(familyAssignmentsKey('2026-12-14').startsWith('lessons:')).toBe(true)
    expect(schoolAssignmentsKey('2026-12-14').startsWith('public:')).toBe(true)
    expect((await getWeeklyAssignments('2026-12-14')).source).toBe('none')
    await saveSchoolAssignments({ ...emptyWeek('2026-12-14'), sameForWeek: true, all: [{ kind: 'abc', value: 'Aa' }] })
    expect((await getWeeklyAssignments('2026-12-14')).source).toBe('school')
    await saveFamilyAssignments({ ...emptyWeek('2026-12-14'), schedule: 'mon-thu' })
    const r = await getWeeklyAssignments('2026-12-14')
    expect(r.source).toBe('family')
    expect(r.plan.schedule).toBe('mon-thu')
  })

  it("today's assignment, and the next school day on a weekend", async () => {
    const thu = new Date(2026, 11, 17)
    const wk = mondayOf(thu)
    await saveFamilyAssignments({ ...emptyWeek(wk), days: { thu: [{ kind: 'words', value: 'APPLE' }], mon: [{ kind: 'numbers', value: 'ONE' }] } })
    const t = await getTodaysAssignment(thu)
    expect(t.isToday).toBe(true); expect(t.day).toBe('thu'); expect(t.items[0].value).toBe('APPLE')
    await saveFamilyAssignments(copyToWeek({ ...emptyWeek(wk), days: { mon: [{ kind: 'numbers', value: 'ONE' }] } }, addWeeks(wk, 1)))
    const sat = await getTodaysAssignment(new Date(2026, 11, 19))
    expect(sat.isToday).toBe(false); expect(sat.day).toBe('mon'); expect(sat.plan.weekOf).toBe('2026-12-21')
  })
})

describe('weekly assignments UI', () => {
  it('teachers open the builder from Weekly lessons, pick Mon–Thu and same for whole week, and save', async () => {
    mount({ parent: adult, isTeacher: true })
    tap(await screen.findByTestId('open-weekly'))
    const b = await screen.findByTestId('weekly-builder')
    expect(within(b).getByRole('button', { name: 'Monday–Friday' })).toHaveAttribute('aria-pressed', 'true')
    tap(within(b).getByRole('button', { name: 'Monday–Thursday' }))
    expect(within(b).queryByRole('tab', { name: /Friday/ })).toBeNull()
    fireEvent.click(within(b).getByTestId('same-for-week'))
    fireEvent.change(within(b).getByTestId('builder-typed'), { target: { value: 'grapes' } })
    tap(within(b).getByRole('button', { name: 'Add' }))
    tap(within(b).getByTestId('save-assignments'))
    await waitFor(async () => {
      const r = await getWeeklyAssignments(mondayOf(new Date()))
      expect(r.source).toBe('family')
      expect(r.plan.schedule).toBe('mon-thu')
      expect(r.plan.sameForWeek).toBe(true)
      expect(r.plan.all).toEqual([{ kind: 'words', value: 'GRAPES' }])
    })
  })

  it('repeat this week copies the plan to next week', async () => {
    const wk = mondayOf(new Date())
    await saveFamilyAssignments({ ...emptyWeek(wk), sameForWeek: true, all: [{ kind: 'words', value: 'APPLE' }] })
    window.history.replaceState({}, '', '/homework?weekly=1')
    mount({ parent: adult })
    const b = await screen.findByTestId('weekly-builder')
    await waitFor(() => expect(within(b).getByTestId('repeat-week')).not.toBeDisabled())
    tap(within(b).getByTestId('repeat-week'))
    await waitFor(async () => {
      const r = await getWeeklyAssignments(addWeeks(wk, 1))
      expect(r.plan.all).toEqual([{ kind: 'words', value: 'APPLE' }])
    })
  })

  it('kids and parents see the assignment on Homework; kids cannot open the builder', async () => {
    const wk = mondayOf(new Date())
    await saveFamilyAssignments({ ...emptyWeek(wk), sameForWeek: true, all: [{ kind: 'words', value: 'BANANA' }] })
    window.history.replaceState({}, '', '/homework?weekly=1')
    mount()
    const panel = await screen.findByTestId('todays-assignment')
    expect(within(panel).getAllByText('banana').length).toBeGreaterThan(0)
    expect(screen.queryByTestId('weekly-builder')).toBeNull()
    expect(screen.queryByTestId('open-weekly')).toBeNull()
    tap(within(panel).getByTestId('toggle-week-plan'))
    expect(within(panel).getByTestId('week-plan')).toBeInTheDocument()
    expect(await getStore().keys('lessons:weekly-assignments:')).toHaveLength(1)
  })

  it('shows nothing extra when no weekly assignment exists', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Weekly lessons' })
    expect(screen.queryByTestId('todays-assignment')).toBeNull()
  })
})
