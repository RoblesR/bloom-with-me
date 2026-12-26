import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, getStore, setStore } from '../storage/store'
import { LocalClassroom } from '../classroom/backend'
import { LocalRoles, SupabaseRoles, type RolesClient } from './backend'
import { canOpenStaff, normInviteCode, sessionActualEnd, sessionStatus, staffScope, summarizeWork, visibleStudents } from './work'
import type { StaffMember, StudentRef } from './types'
import { seedDemoClass } from './demoSeed'

const staff = (over: Partial<StaffMember> = {}): StaffMember => ({ userId: 'me', displayName: 'Ms. S', role: 'bii', allClasses: false, classroomIds: [], ...over })

describe('role gating', () => {
  it('only staff or admins can open the staff dashboard', () => {
    expect(canOpenStaff(null)).toBe(false)
    expect(canOpenStaff({ staff: null, isAdmin: false })).toBe(false)
    expect(canOpenStaff({ staff: staff(), isAdmin: false })).toBe(true)
    expect(canOpenStaff({ staff: null, isAdmin: true })).toBe(true)
  })
  it('scopes staff to assigned classes plus classes they teach; all-classes staff and admins see every class', () => {
    const rooms = [{ id: 'r1', teacherId: 't' }, { id: 'r2', teacherId: 'me' }, { id: 'r3', teacherId: 't' }]
    expect([...staffScope('me', null, false, rooms)]).toEqual([])
    expect([...staffScope('me', staff({ classroomIds: ['r1'] }), false, rooms)].sort()).toEqual(['r1', 'r2'])
    expect([...staffScope('me', staff({ allClasses: true }), false, rooms)].sort()).toEqual(['r1', 'r2', 'r3'])
    expect([...staffScope('me', null, true, rooms)].sort()).toEqual(['r1', 'r2', 'r3'])
  })
  it('never shows students without parent consent', () => {
    const s = [{ classroomId: 'r1', parentConsent: true, n: 'a' }, { classroomId: 'r1', parentConsent: false, n: 'b' }, { classroomId: 'r2', parentConsent: true, n: 'c' }]
    expect(visibleStudents(new Set(['r1']), s).map((x) => x.n)).toEqual(['a'])
  })
  it('normalizes typed link codes', () => { expect(normInviteCode(' k7q2-mxpa ')).toBe('K7Q2MXPA') })
})

describe('summarizeWork (data scoping)', () => {
  const rows = [
    { key: 'tracing:c1:a', value: { kind: 'letter', value: 'A', timestamp: 1, childId: 'c1' } },
    { key: 'tracing:c1:b', value: { kind: 'word', value: 'DOG', timestamp: 3, childId: 'c1' } },
    { key: 'tracing:c1:c', value: { kind: 'word', value: 'DOG', timestamp: 4, childId: 'c1' } },
    { key: 'tracing:c2:z', value: { kind: 'word', value: 'CAT', timestamp: 9, childId: 'c2' } },
    { key: 'confusion:x', value: { id: 'x', childId: 'c1', childName: 'A', phrase: 'Water', signal: 'repeat', timestamp: 5 } },
    { key: 'confusion:y', value: { id: 'y', childId: 'c2', childName: 'B', phrase: 'Bath', signal: 'no-response', timestamp: 6 } },
    { key: 'lessons:week:1', value: { week: 1, subjects: [{ cards: [{ id: 'k1', word: 'APPLE' }, { id: 'k2', word: 'DOG' }] }] } },
    { key: 'lessons:progress:c1', value: [{ childId: 'c1', week: 1, done: ['k1'] }] },
    { key: 'lessons:progress:c2', value: [{ childId: 'c2', week: 1, done: ['k1', 'k2'] }] },
  ]
  it('counts only the chosen child, even if other rows come back', () => {
    const w = summarizeWork('c1', rows)
    expect(w.tracing).toMatchObject({ letters: 1, words: 2, distinctWords: ['DOG'], lastAt: 4 })
    expect(w.confusion.total).toBe(1)
    expect(w.confusion.recent[0].phrase).toBe('Water')
    expect(w.homework).toEqual([{ week: 1, done: 1, total: 2, words: ['APPLE'] }])
    expect(w.lastActive).toBe(5)
  })
  it('returns an empty summary for a child with no rows', () => {
    const w = summarizeWork('nobody', rows)
    expect(w.tracing.letters + w.tracing.words + w.confusion.total + w.homework.length).toBe(0)
  })
})

describe('LocalRoles (demo backend)', () => {
  let user = 'teacher'
  const who = () => user
  let classes: LocalClassroom
  let r1 = '', r2 = ''
  beforeEach(async () => {
    setStore(new MemoryStore())
    user = 'teacher'
    classes = new LocalClassroom(who)
    const a = await classes.createClassroom('Room 4'); r1 = a.id
    const b = await classes.createClassroom('Room 9'); r2 = b.id
    user = 'fam-1'
    await classes.join({ code: a.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })
    await classes.join({ code: b.joinCode, childId: 'c_e', displayName: 'Eva', consent: true })
    await classes.join({ code: a.joinCode, childId: 'c_m', displayName: 'Mia', consent: true })
    await classes.setConsent(r1, 'c_m', false)
    await getStore().set('tracing:c_j:t1', { id: 't1', childId: 'c_j', kind: 'word', value: 'DOG', timestamp: 1 })
    await getStore().set('tracing:c_e:t2', { id: 't2', childId: 'c_e', kind: 'word', value: 'CAT', timestamp: 2 })
    user = 'staff-s'
  })
  const jayden: StudentRef = { ownerId: 'fam-1', childId: 'c_j', displayName: 'Jayden' }
  const eva: StudentRef = { ownerId: 'fam-1', childId: 'c_e', displayName: 'Eva' }

  it('a non-staff account gets no roster and cannot review', async () => {
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    expect(canOpenStaff(await roles.myRoles())).toBe(false)
    expect(await roles.staffRoster()).toEqual([])
    await expect(roles.markReviewed(jayden, 'on-track')).rejects.toThrow(/not in your classes/)
    await expect(roles.studentWork(jayden)).rejects.toThrow()
  })
  it('class-scoped staff see only consented students in their classes', async () => {
    await getStore().set('roles:staff', [staff({ userId: 'staff-s', classroomIds: [r1] })])
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual(['Jayden'])
    expect((await roles.studentWork(jayden)).tracing.distinctWords).toEqual(['DOG'])
    await expect(roles.studentWork(eva)).rejects.toThrow(/not in your classes/)
    await expect(roles.createInvite(eva)).rejects.toThrow(/not in your classes/)
  })
  it('all-classes staff see every consented student', async () => {
    await getStore().set('roles:staff', [staff({ userId: 'staff-s', allClasses: true })])
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    expect((await roles.staffRoster()).map((s) => s.displayName).sort()).toEqual(['Eva', 'Jayden'])
    expect((await roles.staffClassrooms()).map((r) => r.id).sort()).toEqual([r1, r2].sort())
  })
  it('a parent links with a one-time code and sees only that child, read-only', async () => {
    await getStore().set('roles:staff', [staff({ userId: 'staff-s', classroomIds: [r1] })])
    const roles = new LocalRoles(who, { demoIsAdmin: false })
    await roles.markReviewed(jayden, 'great-week')
    const inv = await roles.createInvite(jayden)
    expect(inv.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)

    user = 'parent-p'
    expect(canOpenStaff(await roles.myRoles())).toBe(false)
    await expect(roles.studentWork(jayden)).rejects.toThrow()
    const link = await roles.redeemInvite(inv.code.toLowerCase())
    expect(link).toMatchObject({ ownerId: 'fam-1', childId: 'c_j', displayName: 'Jayden' })
    expect((await roles.myRoles()).linkedChildren).toBe(1)
    const w = await roles.studentWork(jayden)
    expect(w.tracing.distinctWords).toEqual(['DOG'])
    expect(w.reviews[0]).toMatchObject({ status: 'great-week', reviewerName: 'Ms. S' })
    await expect(roles.studentWork(eva)).rejects.toThrow()
    await expect(roles.markReviewed(jayden, 'on-track')).rejects.toThrow()

    user = 'parent-q'
    await expect(roles.redeemInvite(inv.code)).rejects.toThrow(/not valid or has expired/)
    expect(await roles.myLinks()).toEqual([])

    user = 'parent-p'
    await roles.unlink(jayden)
    await expect(roles.studentWork(jayden)).rejects.toThrow()
  })
  it('rejects expired and malformed codes', async () => {
    let now = 1_000
    const roles = new LocalRoles(who, { now: () => now })
    const inv = await roles.createInvite(jayden)
    now += 15 * 86_400_000
    user = 'parent-p'
    await expect(roles.redeemInvite(inv.code)).rejects.toThrow(/expired/)
    await expect(roles.redeemInvite('nope')).rejects.toThrow(/not valid/)
  })
  it('only admins manage staff', async () => {
    const notAdmin = new LocalRoles(who, { demoIsAdmin: false })
    await expect(notAdmin.addStaff({ email: 'a@b.co', displayName: 'A', role: 'teacher', allClasses: false, classroomIds: [] })).rejects.toThrow(/admins/)
    const admin = new LocalRoles(who)
    await admin.addStaff({ email: 'T@School.org ', displayName: 'Ms. T', role: 'teacher', allClasses: false, classroomIds: [r1] })
    expect(await admin.listStaff()).toMatchObject([{ email: 't@school.org', role: 'teacher', classroomIds: [r1] }])
  })
  it('the demo sample class seeds a roster with work', async () => {
    user = 'demo-teacher'
    await seedDemoClass('demo-teacher')
    await seedDemoClass('demo-teacher') // idempotent
    const roles = new LocalRoles(who)
    const roster = (await roles.staffRoster()).filter((s) => s.classroomName === 'Room 4 (sample)')
    expect(roster).toHaveLength(6)
    const w = await roles.studentWork(roster.find((s) => s.displayName === 'Mia')!)
    expect(w.confusion.total).toBe(2)
    expect(w.homework[0]).toMatchObject({ week: 1, done: 3 })
  })
})

/** Records every query so tests can check that the app always scopes by owner, child and signed-in user. */
function fakeClient(data: Record<string, unknown>, errors: Record<string, { message: string; code?: string }> = {}) {
  const calls: { table: string; ops: [string, ...unknown[]][] }[] = []
  const client: RolesClient = {
    from(table: string) {
      const rec = { table, ops: [] as [string, ...unknown[]][] }
      calls.push(rec)
      const q: Record<string, unknown> = {}
      for (const op of ['select', 'insert', 'update', 'delete', 'eq', 'in', 'like', 'order', 'single', 'maybeSingle']) {
        q[op] = (...args: unknown[]) => { rec.ops.push([op, ...args]); return q }
      }
      q.then = (res: (v: unknown) => unknown) => Promise.resolve(errors[table] ? { data: null, error: errors[table] } : { data: data[table] ?? null, error: null }).then(res)
      return q as never
    },
  }
  return { client, calls }
}

describe('SupabaseRoles (mocked client)', () => {
  it('reads a child\'s work only from that account\'s rows, by child key', async () => {
    const { client, calls } = fakeClient({ family_kv: [], student_reviews: [] })
    await new SupabaseRoles(client, () => 'staff-s').studentWork({ ownerId: 'fam-1', childId: 'child_a', displayName: 'A' })
    const fam = calls.filter((c) => c.table === 'family_kv')
    expect(fam).toHaveLength(4)
    for (const c of fam) expect(c.ops).toContainEqual(['eq', 'parent_id', 'fam-1'])
    expect(fam.map((c) => c.ops.find((o) => o[0] === 'like' || (o[0] === 'eq' && o[1] === 'key'))?.[2])).toEqual(['tracing:child\\_a:%', 'lessons:progress:child_a', 'confusion:%', 'lessons:week:%'])
    expect(calls.find((c) => c.table === 'student_reviews')!.ops).toEqual(expect.arrayContaining([['eq', 'owner_id', 'fam-1'], ['eq', 'child_id', 'child_a']]))
  })
  it('redeems a code by sending only the code (the database fills in the child)', async () => {
    const { client, calls } = fakeClient({ parent_links: { owner_id: 'o', child_id: 'c', display_name: 'Jayden', created_at: '2026-12-01T00:00:00Z' } })
    const link = await new SupabaseRoles(client, () => 'parent-p').redeemInvite('jayd-2345')
    expect(link.displayName).toBe('Jayden')
    expect(calls[0].ops[0]).toEqual(['insert', { invite_code: 'JAYD2345' }])
  })
  it('shows a friendly message when the database rejects a code', async () => {
    const { client } = fakeClient({}, { parent_links: { message: 'raw', code: '22023' } })
    await expect(new SupabaseRoles(client, () => 'p').redeemInvite('JAYD2345')).rejects.toThrow(/not valid or has expired/)
  })
  it('lists and removes only the signed-in parent\'s links', async () => {
    const { client, calls } = fakeClient({ parent_links: [] })
    const b = new SupabaseRoles(client, () => 'parent-p')
    await b.myLinks()
    await b.unlink({ ownerId: 'o', childId: 'c' })
    expect(calls[0].ops).toContainEqual(['eq', 'parent_user_id', 'parent-p'])
    expect(calls[1].ops).toEqual(expect.arrayContaining([['delete'], ['eq', 'parent_user_id', 'parent-p'], ['eq', 'owner_id', 'o'], ['eq', 'child_id', 'c']]))
  })
  it('non-staff get an empty roster without querying students', async () => {
    const { client, calls } = fakeClient({ staff_members: null, admins: null, parent_links: [], staff_classrooms: [] })
    expect(await new SupabaseRoles(client, () => 'parent-p').staffRoster()).toEqual([])
    expect(calls.some((c) => c.table === 'classroom_students')).toBe(false)
  })
  it('staff roster keeps only consented students in classes the database returned', async () => {
    const { client, calls } = fakeClient({
      staff_members: { user_id: 's', display_name: 'Ms. S', role: 'bii', all_classes: false }, admins: null, parent_links: [], staff_classrooms: [{ classroom_id: 'r1' }],
      classrooms: [{ id: 'r1', name: 'Room 4' }],
      classroom_students: [{ classroom_id: 'r1', child_id: 'c_j', parent_id: 'o', display_name: 'Jayden' }, { classroom_id: 'r9', child_id: 'c_own', parent_id: 's', display_name: 'Own kid' }],
    })
    const roster = await new SupabaseRoles(client, () => 's').staffRoster()
    expect(roster).toEqual([{ ownerId: 'o', childId: 'c_j', displayName: 'Jayden', classroomId: 'r1', classroomName: 'Room 4' }])
    expect(calls.find((c) => c.table === 'classroom_students')!.ops).toContainEqual(['eq', 'parent_consent', true])
  })
  it('adding staff needs an existing account', async () => {
    const { client } = fakeClient({ parents: null })
    await expect(new SupabaseRoles(client, () => 'admin').addStaff({ email: 'new@school.org', displayName: '', role: 'teacher', allClasses: true, classroomIds: [] })).rejects.toThrow(/sign in once/)
  })
})

describe('Parent share codes & timed BII/teacher sessions (LocalRoles)', () => {
  beforeEach(() => setStore(new MemoryStore()))
  const H = 3_600_000

  async function setup() {
    const state = { user: 'parent-1' as string | null, clock: new Date(2026, 11, 21, 8, 30).getTime() }
    const roles = new LocalRoles(() => state.user, { now: () => state.clock, demoIsAdmin: false })
    const jayden = { ownerId: 'parent-1', childId: 'c_jayden', displayName: 'Jayden' }
    await getStore().set('roles:staff', [
      { userId: 'teacher-1', displayName: 'Ms. Morales', role: 'teacher', allClasses: false, classroomIds: [] },
      { userId: 'bii-1', displayName: 'Alex Rivera', role: 'bii', allClasses: false, classroomIds: [] },
      { userId: 'bii-2', displayName: 'Sam Lee', role: 'bii', allClasses: false, classroomIds: [] },
    ])
    state.user = 'parent-1'
    const share = await roles.createParentShareCode(jayden)
    return { state, roles, jayden, share }
  }

  it('lets a parent generate a multi-use code that a teacher and BIIs redeem under their own profiles, with start/end times', async () => {
    const { state, roles, jayden, share } = await setup()
    expect(share.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)

    state.user = 'random-parent'
    await expect(roles.connectWithParentCode(share.code, '2026-12-21')).rejects.toThrow(/Only staff, BII, or teacher/)

    // Teacher 8:30–9:30 (default +1 hour)
    state.user = 'teacher-1'
    const t0 = state.clock
    const tConn = await roles.connectWithParentCode(share.code.toLowerCase(), '2026-12-21')
    expect(tConn).toMatchObject({ displayName: 'Jayden', staffDisplayName: 'Ms. Morales', staffRole: 'teacher' })
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual(['Jayden'])

    state.user = 'parent-1'
    let logs = await roles.listDailyWorkLogs(jayden)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ staffDisplayName: 'Ms. Morales', sessionStartAt: t0, sessionEndAt: t0 + H, endedAt: null })
    expect(sessionStatus(logs[0], state.clock)).toBe('active')
  })

  it('rejects an end time that is not after the start time', async () => {
    const { state, roles, share } = await setup()
    state.user = 'bii-1'
    await expect(roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock + H, endAt: state.clock })).rejects.toThrow(/after the start time/)
  })

  it('signs a BII out automatically once the end time passes, and the same code works again the next day', async () => {
    const { state, roles, share } = await setup()
    state.user = 'bii-1'
    await roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock, endAt: state.clock + 2 * H })
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual(['Jayden'])
    state.clock += 2 * H + 60_000
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual([])
    state.user = 'parent-1'
    const [log] = await roles.listDailyWorkLogs({ ownerId: 'parent-1', childId: 'c_jayden' })
    expect(sessionStatus(log, state.clock)).toBe('signed-out')

    // Next day the same BII uses the same parent code again
    state.clock += 20 * H
    state.user = 'bii-1'
    await roles.connectWithParentCode(share.code, '2026-12-22')
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual(['Jayden'])
  })

  it('ends a session early with "Sign out / Hand off" and a note', async () => {
    const { state, roles, jayden, share } = await setup()
    state.user = 'bii-1'
    await roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock, endAt: state.clock + 3 * H })
    const [mine] = await roles.listDailyWorkLogs(jayden)
    state.clock += H
    const ended = await roles.endDailyWorkSession(mine.id, 'Emergency handoff')
    expect(ended).toMatchObject({ endedAt: state.clock, endReason: 'manual', endNote: 'Emergency handoff' })
    expect(sessionStatus(ended, state.clock)).toBe('signed-out')
    expect(sessionActualEnd(ended)).toBe(state.clock)
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual([])
    // another staff member cannot end my session
    state.user = 'bii-2'
    await expect(roles.endDailyWorkSession(mine.id)).rejects.toThrow(/not found/)
  })

  it('hands off automatically when a second BII connects with the same code, and records every shift in order', async () => {
    const { state, roles, jayden, share } = await setup()
    const day = '2026-12-21'
    const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m).getTime()

    state.user = 'bii-1'
    await roles.connectWithParentCode(share.code, day, { startAt: at(8, 30), endAt: at(12, 30) })

    // BII #2 arrives at 11:00 while BII #1 is still active (e.g. BII #1 had to leave suddenly)
    state.clock = at(11)
    state.user = 'bii-2'
    await roles.connectWithParentCode(share.code, day, { startAt: at(11), endAt: at(14, 30) })
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual(['Jayden'])
    state.user = 'bii-1'
    expect((await roles.staffRoster()).map((s) => s.displayName)).toEqual([])

    // BII #1 comes back for an afternoon shift after BII #2's session ends
    state.clock = at(14, 45)
    await roles.connectWithParentCode(share.code, day, { startAt: at(14, 45), endAt: at(16) })

    state.user = 'parent-1'
    const logs = (await roles.studentWork(jayden)).dailyLogs
    expect(logs.map((l) => [l.staffDisplayName, l.sessionStartAt, sessionActualEnd(l), l.endReason])).toEqual([
      ['Alex Rivera', at(14, 45), at(16), null],
      ['Sam Lee', at(11), at(14, 30), null],
      ['Alex Rivera', at(8, 30), at(11), 'handoff'],
    ])
    expect(logs[2].endNote).toBe('Handed off to Sam Lee')
  })

  it('lets a teacher copy a parent or teacher link code, remotely sign a BII out, and auto-ends only BII sessions at 15:30', async () => {
    const { state, roles, jayden, share } = await setup()
    state.user = 'teacher-1'
    await roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock, endAt: new Date(2026, 11, 21, 16, 30).getTime() })
    const invite = await roles.createInvite(jayden)
    const listed = await roles.listStudentLinkCodes(jayden)
    expect(listed.map((c) => c.code).sort()).toEqual([invite.code, share.code].sort())
    expect(listed.some((c) => c.source === 'parent')).toBe(true)
    expect(listed.some((c) => c.source === 'teacher')).toBe(true)

    state.user = 'bii-1'
    await roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock, endAt: new Date(2026, 11, 21, 16, 0).getTime() })
    const [biiLog] = await roles.listDailyWorkLogs(jayden)
    expect(biiLog.staffRole).toBe('bii')

    state.user = 'teacher-1'
    const signed = await roles.signOutBiiSession(biiLog.id)
    expect(signed).toMatchObject({ staffRole: 'bii', endReason: 'teacher' })
    await expect(roles.signOutBiiSession((await roles.listDailyWorkLogs(jayden)).find((l) => l.staffRole === 'teacher')!.id)).rejects.toThrow(/Only a BII session/)

    state.user = 'teacher-1'
    await roles.recordDailyWorkLog(jayden, '2026-12-21', { startAt: state.clock, endAt: new Date(2026, 11, 21, 16, 30).getTime() })
    state.clock = new Date(2026, 11, 21, 15, 31).getTime()
    expect(await roles.applyBiiDailyCutoff(state.clock, '15:30')).toBe(0)
    expect(sessionStatus((await roles.listDailyWorkLogs(jayden)).find((l) => l.staffRole === 'teacher' && !l.endedAt)!, state.clock)).toBe('active')

    state.clock = new Date(2026, 11, 21, 8, 30).getTime()
    state.user = 'bii-2'
    await roles.connectWithParentCode(share.code, '2026-12-21', { startAt: state.clock, endAt: new Date(2026, 11, 21, 16, 0).getTime() })
    state.clock = new Date(2026, 11, 21, 15, 31).getTime()
    expect(await roles.applyBiiDailyCutoff(state.clock, '15:30')).toBe(1)
    const after = await roles.listDailyWorkLogs(jayden)
    expect(after.find((l) => l.staffUserId === 'bii-2')).toMatchObject({ endReason: 'cutoff' })
  })

  it('revoking the share code blocks new connections', async () => {
    const { state, roles, share } = await setup()
    state.user = 'parent-1'
    await roles.revokeParentShareCode(share.code)
    state.user = 'bii-2'
    await expect(roles.connectWithParentCode(share.code, '2026-12-21')).rejects.toThrow(/not valid or has expired/)
  })
})

describe('Parent share codes & daily log (SupabaseRoles)', () => {
  it('calls connect_with_parent_code and record_daily_work_log RPCs and merges parent-code students into roster', async () => {
    const rpcCalls: { fn: string; params: unknown }[] = []
    const { client } = fakeClient({
      staff_members: { user_id: 'bii-1', display_name: 'Alex Rivera', role: 'bii', all_classes: false },
      admins: null,
      parent_links: [],
      staff_classrooms: [],
      classrooms: [],
      classroom_students: [],
      staff_student_connections: [{ owner_id: 'p1', child_id: 'c_j', display_name: 'Jayden', connected_at: '2026-12-21T16:00:00Z' }],
      student_daily_work_logs: [{ id: 'log-1', owner_id: 'p1', child_id: 'c_j', work_date: '2026-12-21', staff_user_id: 'bii-1', staff_display_name: 'Alex Rivera', staff_role: 'bii', first_connected_at: new Date(Date.now() - 60_000).toISOString(), last_active_at: new Date().toISOString(), session_start_at: new Date(Date.now() - 60_000).toISOString(), session_end_at: new Date(Date.now() + 3_600_000).toISOString(), ended_at: null, end_reason: null, end_note: null }],
      parent_share_codes: { code: 'ABCD2345', owner_id: 'p1', child_id: 'c_j', display_name: 'Jayden', created_at: '2026-12-21T15:00:00Z', expires_at: '2027-01-04T15:00:00Z', revoked_at: null },
    })
    client.rpc = (fn: string, params?: Record<string, unknown>) => {
      rpcCalls.push({ fn, params })
      if (fn === 'connect_with_parent_code') {
        return Promise.resolve({
          data: [{ owner_id: 'p1', child_id: 'c_j', display_name: 'Jayden', staff_user_id: 'bii-1', staff_display_name: 'Alex Rivera', staff_role: 'bii', connected_at: '2026-12-21T16:00:00Z' }],
          error: null,
        })
      }
      return Promise.resolve({
        data: [{ id: 'log-1', owner_id: 'p1', child_id: 'c_j', work_date: '2026-12-21', staff_user_id: 'bii-1', staff_display_name: 'Alex Rivera', staff_role: 'bii', first_connected_at: '2026-12-21T16:00:00Z', last_active_at: '2026-12-21T16:30:00Z' }],
        error: null,
      })
    }

    const sb = new SupabaseRoles(client, () => 'bii-1')
    const conn = await sb.connectWithParentCode('abcd-2345', '2026-12-21')
    expect(conn).toMatchObject({ ownerId: 'p1', childId: 'c_j', displayName: 'Jayden', staffDisplayName: 'Alex Rivera', staffRole: 'bii' })
    expect(rpcCalls[0]).toEqual({ fn: 'connect_with_parent_code', params: { p_code: 'ABCD2345', p_work_date: '2026-12-21' } })

    const s0 = Date.now(), s1 = s0 + 3_600_000
    const log = await sb.recordDailyWorkLog({ ownerId: 'p1', childId: 'c_j' }, '2026-12-21', { startAt: s0, endAt: s1 })
    expect(rpcCalls[1]).toEqual({ fn: 'record_daily_work_log', params: { p_owner_id: 'p1', p_child_id: 'c_j', p_work_date: '2026-12-21', p_session_start: new Date(s0).toISOString(), p_session_end: new Date(s1).toISOString() } })
    await sb.endDailyWorkSession('log-1', 'Emergency handoff')
    expect(rpcCalls[2]).toEqual({ fn: 'end_daily_work_session', params: { p_session_id: 'log-1', p_note: 'Emergency handoff' } })
    expect(log).toMatchObject({ id: 'log-1', workDate: '2026-12-21', staffDisplayName: 'Alex Rivera', staffRole: 'bii' })

    const roster = await sb.staffRoster()
    expect(roster).toEqual([{ ownerId: 'p1', childId: 'c_j', displayName: 'Jayden', classroomId: '__parent_code__', classroomName: 'Parent code', connectionSource: 'parent-code' }])
  })
})
