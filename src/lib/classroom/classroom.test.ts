import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { recordTracing } from '../progress/tracing'
import { LocalClassroom, SupabaseClassroom, type ClassroomClient } from './backend'
import { attendance, demosToCsv, startOfWeek } from './log'
import { InactivityTimer } from './inactivity'
import { PICTURE_OPTIONS, callUpLine, checkPicture, pictureChoices, selectStudent, visibleRoster } from './roster'
import type { Demonstration, RosterStudent } from './types'

const st = (over: Partial<RosterStudent>): RosterStudent => ({ classroomId: 'r1', childId: 'c1', parentId: 'p1', displayName: 'Jayden', parentConsent: true, ...over })

describe('roster selection', () => {
  it('shows only consented students, sorted by name', () => {
    const r = visibleRoster([st({ childId: 'a', displayName: 'Zoe' }), st({ childId: 'b', displayName: 'Eva', parentConsent: false }), st({ childId: 'c', displayName: 'Ana' })])
    expect(r.map((s) => s.displayName)).toEqual(['Ana', 'Zoe'])
  })
  it('tapping a card with no favorite picture goes straight to the session', () => {
    expect(selectStudent(st({})).kind).toBe('session')
  })
  it('tapping a card with a favorite picture asks "which picture is yours?"', () => {
    const s = st({ picturePassword: 'dog' as never })
    const pick = selectStudent(st({ picturePassword: 'car' }), 7)
    expect(pick.kind).toBe('picture-check')
    if (pick.kind === 'picture-check') {
      expect(pick.choices).toHaveLength(4)
      expect(new Set(pick.choices).size).toBe(4)
      expect(pick.choices).toContain('car')
      pick.choices.forEach((c) => expect(PICTURE_OPTIONS).toContain(c))
    }
    expect(checkPicture(st({ picturePassword: 'car' }), 'car')).toBe(true)
    expect(checkPicture(st({ picturePassword: 'car' }), 'home')).toBe(false)
    expect(s.displayName).toBe('Jayden')
  })
  it('picture choices are stable for a seed and vary across seeds', () => {
    expect(pictureChoices('home', 42)).toEqual(pictureChoices('home', 42))
    const orders = new Set(Array.from({ length: 12 }, (_, i) => pictureChoices('home', i + 1).join(',')))
    expect(orders.size).toBeGreaterThan(1)
  })
  it('call-up line', () => {
    expect(callUpLine(' Jayden ')).toBe('Hey Jayden, come show what you learned!')
  })
})

describe('attendance + CSV', () => {
  const now = new Date(2026, 11, 2, 14, 0).getTime() // Wednesday 2pm local
  const demo = (childId: string, at: number, outcome: Demonstration['outcome'] = 'success'): Demonstration => ({ id: `${childId}${at}`, classroomId: 'r1', childId, activity: 'tracing', items: ['CAT'], outcome, at })
  const students = [st({ childId: 'j', displayName: 'Jayden' }), st({ childId: 'e', displayName: 'Eva' }), st({ childId: 'm', displayName: 'Mia' })]
  it('who has and hasn\'t gone up today / this week', () => {
    const demos = [demo('j', now - 60_000), demo('j', now - 2 * 60_000, 'needs-help'), demo('e', now - 2 * 86_400_000)]
    const a = attendance(students, demos, now)
    expect(a.notYetToday.map((s) => s.displayName)).toEqual(['Eva', 'Mia'])
    expect(a.notYetThisWeek.map((s) => s.displayName)).toEqual(['Mia'])
    const j = a.rows.find((r) => r.student.childId === 'j')!
    expect(j.today).toBe(1) // two demos a minute apart are one turn
    expect(j.lastOutcome).toBe('success')
  })
  it('week starts Monday', () => {
    expect(new Date(startOfWeek(now)).getDay()).toBe(1)
  })
  it('exports CSV with escaping', () => {
    const csv = demosToCsv([{ ...demo('j', now), items: ['Are you thirsty?', 'Yes, please'] }], students)
    const [head, row] = csv.split('\n')
    expect(head).toBe('date,time,student,activity,items,outcome')
    expect(row).toBe('2026-12-02,14:00,Jayden,tracing,"Are you thirsty?; Yes, please",success')
  })
})

describe('inactivity reset', () => {
  afterEach(() => vi.useRealTimers())
  it('fires after the timeout, and taps restart the countdown', () => {
    vi.useFakeTimers()
    const idle = vi.fn()
    const t = new InactivityTimer(1000, idle)
    t.start()
    vi.advanceTimersByTime(900); t.poke()
    vi.advanceTimersByTime(900)
    expect(idle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(idle).toHaveBeenCalledTimes(1)
    expect(t.running).toBe(false)
  })
  it('stop() cancels', () => {
    vi.useFakeTimers()
    const idle = vi.fn(); const t = new InactivityTimer(500, idle)
    t.start(); t.stop(); vi.advanceTimersByTime(1000)
    expect(idle).not.toHaveBeenCalled()
  })
})

describe('session logging (demo backend)', () => {
  let user: string | null = 'parent1'
  let b: LocalClassroom
  beforeEach(() => { setStore(new MemoryStore()); user = 'parent1'; b = new LocalClassroom(() => user, () => new Date(2026, 11, 2, 10).getTime()) })

  it('parents must consent; teachers see only consented students; logs are kept', async () => {
    const room = await b.createClassroom('Room 4')
    await expect(b.join({ code: room.joinCode, childId: 'c_j', displayName: 'Jayden', consent: false })).rejects.toThrow(/consent/i)
    await b.join({ code: room.joinCode.toLowerCase(), childId: 'c_j', displayName: 'Jayden', consent: true, picturePassword: 'car' })
    expect((await b.roster(room.id)).map((s) => s.displayName)).toEqual(['Jayden'])
    await expect(b.join({ code: room.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })).rejects.toThrow('This code was already added for this child')
    expect((await b.memberships()).filter((m) => m.childId === 'c_j')).toHaveLength(1)
    const d = await b.logDemo({ classroomId: room.id, childId: 'c_j', activity: 'tracing', items: ['C', 'A', 'T'], outcome: 'success' })
    expect(d.at).toBe(new Date(2026, 11, 2, 10).getTime())
    expect(await b.listDemos(room.id, 0)).toHaveLength(1)
    await expect(b.logDemo({ classroomId: room.id, childId: 'nobody', activity: 'signs', items: [], outcome: 'success' })).rejects.toThrow(/roster/)
  })

  it('withdrawing consent removes the child from the roster and hides their log', async () => {
    const room = await b.createClassroom('Room 4')
    await b.join({ code: room.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })
    await b.logDemo({ classroomId: room.id, childId: 'c_j', activity: 'signs', items: ['HELLO'], outcome: 'needs-help' })
    await b.setConsent(room.id, 'c_j', false)
    expect(await b.roster(room.id)).toEqual([])
    expect(await b.listDemos(room.id, 0)).toEqual([])
    expect((await b.memberships())[0].parentConsent).toBe(false)
  })

  it('loads the child\'s tracing progress for the session', async () => {
    const room = await b.createClassroom('Room 4')
    await b.join({ code: room.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })
    await recordTracing('c_j', 'letter', 'C'); await recordTracing('c_j', 'word', 'CAT')
    const [s] = await b.roster(room.id)
    expect(await b.childProgress(s)).toMatchObject({ lettersTraced: 1, wordsTraced: 1, words: ['CAT'] })
  })
})

describe('SupabaseClassroom (mocked client)', () => {
  it('logs a demonstration row for the signed-in teacher', async () => {
    const calls: { table: string; op: string; value?: unknown }[] = []
    const row = { id: 'd1', classroom_id: 'r1', child_id: 'c_j', activity: 'tracing', items: ['CAT'], outcome: 'success', demonstrated_at: '2026-12-02T18:00:00.000Z' }
    const q = (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'gte', 'like', 'order', 'single', 'maybeSingle', 'update', 'delete', 'upsert']) chain[m] = () => chain
      chain.insert = (v: unknown) => { calls.push({ table, op: 'insert', value: v }); return chain }
      chain.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: row, error: null }).then(res)
      return chain
    }
    const client = { from: q, rpc: () => Promise.resolve({ data: [], error: null }), storage: { from: () => ({}) } } as unknown as ClassroomClient
    const b = new SupabaseClassroom(client, () => 'teacher-1', () => Date.parse('2026-12-02T18:00:00Z'))
    const d = await b.logDemo({ classroomId: 'r1', childId: 'c_j', activity: 'tracing', items: ['CAT'], outcome: 'success' })
    expect(calls).toEqual([{ table: 'demonstrations', op: 'insert', value: { classroom_id: 'r1', child_id: 'c_j', teacher_id: 'teacher-1', activity: 'tracing', items: ['CAT'], outcome: 'success', demonstrated_at: '2026-12-02T18:00:00.000Z' } }])
    expect(d).toMatchObject({ id: 'd1', childId: 'c_j', at: Date.parse('2026-12-02T18:00:00Z') })
  })
  it('refuses to join without consent before touching the server', async () => {
    const from = vi.fn()
    const b = new SupabaseClassroom({ from, rpc: vi.fn(), storage: { from: vi.fn() } } as unknown as ClassroomClient, () => 'p')
    await expect(b.join({ code: 'X', childId: 'c', displayName: 'A', consent: false })).rejects.toThrow(/consent/i)
    expect(from).not.toHaveBeenCalled()
  })
})
