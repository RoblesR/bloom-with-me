import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, getStore, setStore } from '../lib/storage/store'
import { LocalClassroom } from '../lib/classroom/backend'
import { LocalRoles } from '../lib/roles/backend'
import { SessionContext } from '../lib/auth/Session'
import { StaffDashboard } from './StaffDashboard'
import { ParentProgress } from './ParentProgress'
import { ClassroomJoin } from '../components/classroom/ClassroomJoin'
import { ClassroomDashboard } from './ClassroomDashboard'

let user = 'teacher'
const who = () => user
const session = (id: string) => ({ parent: { id, email: `${id}@x.org` }, setParent: () => {}, isAdmin: false, signOut: async () => {} })
const ui = (el: React.ReactNode, id = user) => render(<SessionContext.Provider value={session(id)}><MemoryRouter>{el}</MemoryRouter></SessionContext.Provider>)

let r1 = ''
beforeEach(async () => {
  setStore(new MemoryStore())
  const classes = new LocalClassroom(who)
  user = 'teacher'
  const a = await classes.createClassroom('Room 4'); r1 = a.id
  const b = await classes.createClassroom('Room 9')
  user = 'fam-1'
  await classes.join({ code: a.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })
  await classes.join({ code: b.joinCode, childId: 'c_e', displayName: 'Eva', consent: true })
  await getStore().set('tracing:c_j:t1', { id: 't1', childId: 'c_j', kind: 'word', value: 'DOG', timestamp: 1 })
  await getStore().set('confusion:x', { id: 'x', childId: 'c_j', childName: 'Jayden', phrase: 'I want water', signal: 'repeat', timestamp: 2 })
  await getStore().set('roles:staff', [{ userId: 'staff-s', displayName: 'Ms. S', role: 'bii', allClasses: false, classroomIds: [r1] }])
})
afterEach(cleanup)

describe('Staff dashboard', () => {
  it('turns away accounts that are not staff', async () => {
    user = 'parent-p'
    ui(<StaffDashboard backend={new LocalRoles(who, { demoIsAdmin: false })} />)
    expect(await screen.findByRole('heading', { name: 'Staff only' })).toBeInTheDocument()
    expect(screen.queryByText('Jayden')).not.toBeInTheDocument()
  })
  it('shows only students in the staff member\'s classes, with drill-down and review', async () => {
    user = 'staff-s'
    ui(<StaffDashboard backend={new LocalRoles(who, { demoIsAdmin: false })} />)
    const roster = await screen.findByRole('list', { name: 'Students' })
    await waitFor(() => expect(within(roster).getByText('Jayden')).toBeInTheDocument())
    expect(within(roster).queryByText('Eva')).not.toBeInTheDocument()
    expect(screen.getByText(/\(BII\) · 1 class/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Staff accounts/ })).not.toBeInTheDocument() // admin-only panel

    fireEvent.click(screen.getByRole('button', { name: "Open Jayden's work" }))
    expect(await screen.findByRole('heading', { name: 'Jayden', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('I want water')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Words traced' })).toHaveTextContent('DOG')
    fireEvent.click(screen.getByRole('button', { name: 'Great week' }))
    expect(await screen.findByText(/Marked “Great week”/)).toBeInTheDocument()
    expect(await screen.findByText(/by Ms. S/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Create a parent link code' }))
    expect(await screen.findByText(/New link code for Jayden: [A-Z2-9]{8}/)).toBeInTheDocument()
    expect(await screen.findByLabelText('Parent email')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Student link codes' })).toBeInTheDocument()
  })
  it('shows staff management to admins', async () => {
    user = 'admin'
    ui(<StaffDashboard backend={new LocalRoles(who)} />)
    expect(await screen.findByRole('heading', { name: /Staff accounts/ })).toBeInTheDocument()
    const roster = await screen.findByRole('list', { name: 'Students' })
    await waitFor(() => expect(within(roster).getByText('Eva')).toBeInTheDocument())
  })
})

describe('Parent progress view', () => {
  it('links a child with a code and shows only that child, read-only', async () => {
    user = 'staff-s'
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    const inv = await roles.createInvite({ ownerId: 'fam-1', childId: 'c_j', displayName: 'Jayden' })
    user = 'parent-p'
    ui(<ParentProgress backend={roles} />)
    expect(await screen.findByRole('heading', { name: 'Link your child' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Link code'), { target: { value: inv.code.toLowerCase() } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(await screen.findByText("You're linked to Jayden.")).toBeInTheDocument()
    expect(await screen.findByText('I want water')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Jayden' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('Eva')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Great week' })).not.toBeInTheDocument()
  })
  it('lets a parent email a reverse share code to the teacher', async () => {
    user = 'parent-p'
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    ui(<ParentProgress backend={roles} />)
    fireEvent.change(await screen.findByLabelText("Child's name"), { target: { value: 'Jayden' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate share code' }))
    expect(await screen.findByLabelText('Teacher email')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Email code' })).toBeInTheDocument()
  })
  it('explains a bad code', async () => {
    user = 'parent-p'
    ui(<ParentProgress backend={new LocalRoles(who, { demoIsAdmin: false })} />)
    fireEvent.change(await screen.findByLabelText('Link code'), { target: { value: 'ZZZZ2222' } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not valid or has expired/)
  })
})

describe('Classroom join-code flows', () => {
  it('blocks a duplicate classroom join code for the same child and shows a clear message', async () => {
    user = 'teacher'
    const classes = new LocalClassroom(who)
    const room = (await classes.listClassrooms()).find((r) => r.id === r1)!
    user = 'fam-1'
    const kids = [{ id: 'c_j', parentId: 'fam-1', name: 'Jayden', sex: 'boy' as const, createdAt: 1 }]
    ui(<ClassroomJoin kids={kids} backend={classes} />)
    fireEvent.change(await screen.findByLabelText('Class join code'), { target: { value: room.joinCode } })
    fireEvent.click(screen.getByRole('checkbox', { name: /parent or guardian and I consent/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Add to class' }))
    expect(await screen.findByRole('status')).toHaveTextContent('This code was already added for this child')
  })

  it('lets a teacher email the classroom join code to a parent and shows student link codes on the roster', async () => {
    user = 'teacher'
    const classes = new LocalClassroom(who)
    const roles = new LocalRoles(who)
    ui(<ClassroomDashboard backend={classes} rolesBackend={roles} />)
    expect(await screen.findByLabelText('Parent email')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Email code' })).toBeInTheDocument()
    expect((await screen.findAllByText('Jayden')).length).toBeGreaterThan(0)
    expect(screen.getByRole('columnheader', { name: 'Link code' })).toBeInTheDocument()
  })
})
