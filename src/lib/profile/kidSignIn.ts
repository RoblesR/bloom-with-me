import { getStore } from '../storage/store'
import { lastClassroomId } from '../classroom/lastClassroom'
import { visibleRoster } from '../classroom/roster'
import type { RosterStudent } from '../classroom/types'
import type { ChildProfile } from './types'

/** Every child profile stored on this device, across family accounts. Used so a kid can pick a profile without an email. */
export async function listDeviceChildren(): Promise<ChildProfile[]> {
  const store = getStore()
  const keys = await store.keys('children:')
  const lists = await Promise.all(keys.map((k) => store.get<ChildProfile[]>(k)))
  const out: ChildProfile[] = []
  const seen = new Set<string>()
  for (const list of lists) {
    for (const c of list ?? []) {
      if (!c?.id || seen.has(c.id)) continue
      seen.add(c.id)
      out.push(c)
    }
  }
  return out
}

export async function localClassroomRoster(classroomId: string): Promise<RosterStudent[]> {
  const students = (await getStore().get<RosterStudent[]>('classroom:students')) ?? []
  return visibleRoster(students.filter((s) => s.classroomId === classroomId))
}

export type KidSignInTarget =
  | { kind: 'classroom'; classroomId: string; roster: RosterStudent[] }
  | { kind: 'family'; children: ChildProfile[] }
  | { kind: 'empty' }

/**
 * Classroom kiosk if this device opened big-screen mode and still has a roster;
 * otherwise the family profile picker; otherwise a grown-up needs to add a child first.
 */
export async function resolveKidSignIn(opts?: {
  classroomId?: string | null
  loadRoster?: (id: string) => Promise<RosterStudent[]>
}): Promise<KidSignInTarget> {
  const classroomId = opts?.classroomId === undefined ? lastClassroomId() : opts.classroomId
  if (classroomId) {
    try {
      const roster = visibleRoster(await (opts?.loadRoster ?? localClassroomRoster)(classroomId))
      if (roster.length) return { kind: 'classroom', classroomId, roster }
    } catch { /* fall through to family profiles on this device */ }
  }
  const children = await listDeviceChildren()
  if (children.length) return { kind: 'family', children }
  return { kind: 'empty' }
}
