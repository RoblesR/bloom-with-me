import { getStore, uid } from '../storage/store'
import type { Classroom, RosterStudent } from '../classroom/types'
import { defaultWeek, familyWeekKey, isValidPlan, progressKey, type WeekPlan, type WeekProgress } from '../lessons/lessons'
import type { ConfusionEvent } from '../confusion/confusion'

const KIDS: { name: string; letters: string; words: string[]; done: number; flags: [string, ConfusionEvent['signal']][] }[] = [
  { name: 'Jayden', letters: 'JAYDEN', words: ['APPLE', 'DOG', 'PARK'], done: 7, flags: [['I want water', 'repeat']] },
  { name: 'Eva', letters: 'EVA', words: ['CAT', 'HOME'], done: 5, flags: [] },
  { name: 'Mia', letters: 'MIA', words: ['BANANA'], done: 3, flags: [['All done', 'no-response'], ['Help please', 'quick-exit']] },
  { name: 'Leo', letters: 'LEO', words: ['FISH', 'BIRD', 'COW', 'HORSE'], done: 9, flags: [] },
  { name: 'Ana', letters: 'ANA', words: [], done: 1, flags: [['Bathroom', 'no-response']] },
  { name: 'Sam', letters: 'SAM', words: ['SCHOOL'], done: 4, flags: [] },
]

/**
 * Demo mode only: a sample class ("Room 4") with six students, tracing, homework and a few confusion flags,
 * so the staff dashboard and parent view can be tried without real children's data. Idempotent.
 */
export async function seedDemoClass(ownerId: string, now = Date.now()): Promise<string> {
  const store = getStore()
  const rooms = (await store.get<(Classroom & { teacherId: string })[]>('classroom:rooms')) ?? []
  let room = rooms.find((r) => r.name === 'Room 4 (sample)')
  if (!room) {
    room = { id: uid('room_'), name: 'Room 4 (sample)', joinCode: 'SAMPLE', teacherId: ownerId }
    await store.set('classroom:rooms', [...rooms, room])
  }
  const students = (await store.get<RosterStudent[]>('classroom:students')) ?? []
  if (students.some((s) => s.classroomId === room!.id)) return room.id

  let plan = await store.get<WeekPlan>(familyWeekKey(1))
  if (!isValidPlan(plan)) { plan = defaultWeek(1); await store.set(familyWeekKey(1), plan) }
  const cards = plan.subjects.flatMap((s) => s.cards)

  const added: RosterStudent[] = []
  for (const [i, k] of KIDS.entries()) {
    const childId = `child_sample_${k.name.toLowerCase()}`
    added.push({ classroomId: room.id, childId, parentId: ownerId, displayName: k.name, photo: null, picturePassword: null, parentConsent: true })
    let t = now - (i + 1) * 3_600_000 - 2 * 86_400_000
    for (const ch of k.letters) { const id = uid('tr_'); await store.set(`tracing:${childId}:${id}`, { id, childId, kind: 'letter', value: ch, timestamp: (t += 40_000) }) }
    for (const w of k.words) { const id = uid('tr_'); await store.set(`tracing:${childId}:${id}`, { id, childId, kind: 'word', value: w, timestamp: (t += 3_600_000) }) }
    const progress: WeekProgress[] = [{ childId, week: 1, done: cards.slice(0, k.done).map((c) => c.id) }]
    await store.set(progressKey(childId), progress)
    for (const [phrase, signal] of k.flags) {
      const id = uid('cf_')
      await store.set(`confusion:${id}`, { id, childId, childName: k.name, phrase, signal, timestamp: (t += 1_800_000) } satisfies ConfusionEvent)
    }
  }
  await store.set('classroom:students', [...students, ...added])
  return room.id
}
