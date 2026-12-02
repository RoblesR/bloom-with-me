import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { addChild } from './children'
import { LAST_CLASSROOM_KEY, rememberClassroom } from '../classroom/lastClassroom'
import { resolveKidSignIn, listDeviceChildren } from './kidSignIn'
import type { RosterStudent } from '../classroom/types'

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => { localStorage.clear() })

const student = (over: Partial<RosterStudent>): RosterStudent => ({
  classroomId: 'room-1', childId: 'c1', parentId: 'p1', displayName: 'Jayden', parentConsent: true, ...over,
})

describe('kids on this device', () => {
  it('lists child profiles from every family stored here, and needs no parent session', async () => {
    await addChild('parent-a', { name: 'Jayden', sex: 'boy' })
    await addChild('parent-b', { name: 'Eva', sex: 'girl' })
    expect((await listDeviceChildren()).map((c) => c.name).sort()).toEqual(['Eva', 'Jayden'])
  })

  it('uses the classroom roster when this device opened big-screen mode and the class still has kids', async () => {
    rememberClassroom('room-1')
    expect(localStorage.getItem(LAST_CLASSROOM_KEY)).toBe('room-1')
    const roster = [student({ displayName: 'Eva', picturePassword: 'car' as never }), student({ childId: 'c2', displayName: 'Mia', parentConsent: false })]
    const target = await resolveKidSignIn({ loadRoster: async () => roster })
    expect(target).toMatchObject({ kind: 'classroom', classroomId: 'room-1' })
    if (target.kind !== 'classroom') return
    expect(target.roster.map((s) => s.displayName)).toEqual(['Eva']) // consented only, via visibleRoster
  })

  it('falls back to the family picker when no classroom was opened here', async () => {
    await addChild('p1', { name: 'Jayden', sex: 'boy' })
    const target = await resolveKidSignIn({ classroomId: null })
    expect(target.kind).toBe('family')
    if (target.kind === 'family') expect(target.children.map((c) => c.name)).toEqual(['Jayden'])
  })

  it('falls back to family profiles if the remembered classroom has no roster', async () => {
    rememberClassroom('room-gone')
    await addChild('p1', { name: 'Eva', sex: 'girl' })
    const target = await resolveKidSignIn({ loadRoster: async () => [] })
    expect(target.kind).toBe('family')
  })

  it('is empty when this device has no kid profiles yet', async () => {
    expect(await resolveKidSignIn({ classroomId: null })).toEqual({ kind: 'empty' })
  })
})
