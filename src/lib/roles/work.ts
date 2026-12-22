import type { ConfusionEvent } from '../confusion/confusion'
import type { TracingEvent } from '../progress/tracing'
import type { WeekPlan, WeekProgress } from '../lessons/lessons'
import type { DailyWorkLog, HomeworkWeek, Review, StaffMember, StudentRef, StudentWork, WorkRow } from './types'

/** Local calendar date key in YYYY-MM-DD format. */
export function todayDateKey(at: Date | number = Date.now()): string {
  const d = typeof at === 'number' ? new Date(at) : at
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Turn one child's synced rows into the summary staff and parents see. Pure, and strict about the child:
 * rows for any other child are ignored even if they were returned.
 */
export function summarizeWork(childId: string, rows: WorkRow[], reviews: Review[] = [], dailyLogs: DailyWorkLog[] = []): StudentWork {
  const tracingPrefix = `tracing:${childId}:`
  const tracing = rows.filter((r) => r.key.startsWith(tracingPrefix) && r.value).map((r) => r.value as TracingEvent)
    .filter((e) => e && (e.kind === 'letter' || e.kind === 'word')).sort((a, b) => a.timestamp - b.timestamp)
  const distinctWords: string[] = []
  let letters = 0, words = 0
  for (const e of tracing) {
    if (e.kind === 'letter') letters++
    else { words++; if (!distinctWords.includes(e.value)) distinctWords.push(e.value) }
  }
  const tracingLast = tracing.length ? tracing[tracing.length - 1].timestamp : null

  const confusion = rows.filter((r) => r.key.startsWith('confusion:') && (r.value as ConfusionEvent | null)?.childId === childId)
    .map((r) => r.value as ConfusionEvent).sort((a, b) => b.timestamp - a.timestamp)
  const bySignal = { 'no-response': 0, 'quick-exit': 0, repeat: 0 } as StudentWork['confusion']['bySignal']
  confusion.forEach((e) => { if (e.signal in bySignal) bySignal[e.signal]++ })

  const plans = new Map<number, WeekPlan>()
  rows.filter((r) => /^lessons:week:\d+$/.test(r.key) && r.value).forEach((r) => { const p = r.value as WeekPlan; plans.set(Number(r.key.split(':')[2]), p) })
  const progress = (rows.find((r) => r.key === `lessons:progress:${childId}`)?.value as WeekProgress[] | undefined) ?? []
  const homework: HomeworkWeek[] = (Array.isArray(progress) ? progress : [])
    .filter((p) => p && p.childId === childId && Array.isArray(p.done))
    .map((p) => {
      const plan = plans.get(p.week)
      const cards = plan?.subjects?.flatMap((s) => s.cards ?? []) ?? []
      const byId = new Map(cards.map((c) => [c.id, c.word]))
      return { week: p.week, done: p.done.length, total: cards.length || null, words: p.done.map((id) => byId.get(id)).filter(Boolean) as string[] }
    })
    .sort((a, b) => b.week - a.week)

  const lastActive = Math.max(tracingLast ?? 0, confusion[0]?.timestamp ?? 0) || null
  const sortedLogs = [...dailyLogs].sort((a, b) => b.workDate.localeCompare(a.workDate) || b.lastActiveAt - a.lastActiveAt)
  return {
    tracing: { letters, words, distinctWords, lastAt: tracingLast, recent: tracing.slice(-8).reverse().map((e) => ({ kind: e.kind, value: e.value, at: e.timestamp })) },
    homework,
    confusion: { total: confusion.length, bySignal, recent: confusion.slice(0, 8) },
    reviews: [...reviews].sort((a, b) => b.at - a.at),
    dailyLogs: sortedLogs,
    lastActive,
  }
}

/** Who may open the staff dashboard: a staff member, or a Bloom admin. */
export const canOpenStaff = (r: { staff: StaffMember | null; isAdmin: boolean } | null) => !!r && (!!r.staff || r.isAdmin)

/**
 * The classes a staff member covers (mirrors private.staff_sees_classroom in the database):
 * admins and all-classes staff see every class; others see assigned classes plus the ones they teach.
 */
export function staffScope(
  me: string, staff: StaffMember | null, isAdmin: boolean,
  rooms: { id: string; teacherId?: string }[],
): Set<string> {
  if (isAdmin || staff?.allClasses) return new Set(rooms.map((r) => r.id))
  if (!staff) return new Set()
  return new Set(rooms.filter((r) => staff.classroomIds.includes(r.id) || r.teacherId === me).map((r) => r.id))
}

/** Consented students in scope, one entry per class. */
export function visibleStudents<S extends { classroomId: string; parentConsent: boolean }>(scope: Set<string>, students: S[]): S[] {
  return students.filter((s) => s.parentConsent && scope.has(s.classroomId))
}

export const studentKey = (s: Pick<StudentRef, 'ownerId' | 'childId'>) => `${s.ownerId}:${s.childId}`

/** Normalize a typed link code: uppercase, no spaces or dashes. */
export const normInviteCode = (c: string) => c.toUpperCase().replace(/[\s-]+/g, '')
export const INVITE_RE = /^[A-Z2-9]{8}$/
