import { getStore } from '../storage/store'
import { dayKey } from './daily'
import type { Subject } from './daily'

/**
 * Teacher weekly assignments: what the students practice each day of a school week.
 *  - Schedule: Monday–Friday (default) or Monday–Thursday.
 *  - Each day holds practice items of the app's existing kinds: words, numbers, ABC letter pairs.
 *  - "Same for whole week": one set of items for every day of the week.
 *  - "Repeat this week": carry the plan over to the next week when the students have not learned it yet.
 *
 * Storage uses the app's existing key-value store, with the same pattern as the weekly lesson plans:
 *  - family copy  lessons:weekly-assignments:<monday>         (syncs with the account's family data)
 *  - school copy  public:lessons:weekly-assignments:<monday>  (org data everyone can read; only Bloom admins can publish)
 * No database schema change is needed.
 */
export type WeekSchedule = 'mon-fri' | 'mon-thu'
export type DayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
export interface AssignmentItem {
  /** words = a word or phrase, numbers = a number word (ONE..TWENTY), abc = a letter pair ("Aa"). */
  kind: Subject
  value: string
}
export interface WeeklyAssignments {
  /** Monday of the week, YYYY-MM-DD. */
  weekOf: string
  schedule: WeekSchedule
  sameForWeek: boolean
  /** Used for every day while sameForWeek is on. */
  all: AssignmentItem[]
  days: Partial<Record<DayId, AssignmentItem[]>>
  updatedAt: number
}

export const DAYS: { id: DayId; label: string; short: string }[] = [
  { id: 'mon', label: 'Monday', short: 'Mon' },
  { id: 'tue', label: 'Tuesday', short: 'Tue' },
  { id: 'wed', label: 'Wednesday', short: 'Wed' },
  { id: 'thu', label: 'Thursday', short: 'Thu' },
  { id: 'fri', label: 'Friday', short: 'Fri' },
]
export const daysFor = (s: WeekSchedule) => (s === 'mon-thu' ? DAYS.slice(0, 4) : DAYS)
export const scheduleLabel = (s: WeekSchedule) => (s === 'mon-thu' ? 'Monday–Thursday' : 'Monday–Friday')

const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }

/** Monday of the week that contains `d` (a weekend belongs to the week that just ended / is coming: Sat/Sun -> the Monday before). */
export function mondayOf(d = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = x.getDay() // 0 Sun
  x.setDate(x.getDate() - ((dow + 6) % 7))
  return dayKey(x)
}
export function addWeeks(monday: string, n: number): string {
  const x = fromKey(monday)
  x.setDate(x.getDate() + 7 * n)
  return dayKey(x)
}
export function weekLabel(monday: string): string {
  const a = fromKey(monday); const b = new Date(a); b.setDate(b.getDate() + 4)
  const f = (d: Date) => d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  return `${f(a)} – ${f(b)}`
}
/** The weekday id of a date, or null on Saturday/Sunday. */
export function dayIdOf(d = new Date()): DayId | null {
  const dow = d.getDay()
  return dow >= 1 && dow <= 5 ? DAYS[dow - 1].id : null
}

export const familyAssignmentsKey = (weekOf: string) => `lessons:weekly-assignments:${weekOf}`
export const schoolAssignmentsKey = (weekOf: string) => `public:lessons:weekly-assignments:${weekOf}`

export function emptyWeek(weekOf: string): WeeklyAssignments {
  return { weekOf, schedule: 'mon-fri', sameForWeek: false, all: [], days: {}, updatedAt: 0 }
}

const KINDS: Subject[] = ['words', 'numbers', 'abc']
function cleanItems(v: unknown): AssignmentItem[] {
  if (!Array.isArray(v)) return []
  const out: AssignmentItem[] = []
  for (const it of v) {
    if (!it || typeof it !== 'object') continue
    const kind = (it as AssignmentItem).kind
    const value = String((it as AssignmentItem).value ?? '').trim()
    if (!KINDS.includes(kind) || !value) continue
    if (!out.some((o) => o.kind === kind && o.value === value)) out.push({ kind, value: kind === 'abc' ? value : value.toUpperCase() })
  }
  return out
}
export function normalizeWeek(raw: unknown, weekOf: string): WeeklyAssignments | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<WeeklyAssignments>
  const days: WeeklyAssignments['days'] = {}
  for (const d of DAYS) days[d.id] = cleanItems(r.days?.[d.id])
  return {
    weekOf,
    schedule: r.schedule === 'mon-thu' ? 'mon-thu' : 'mon-fri',
    sameForWeek: r.sameForWeek === true,
    all: cleanItems(r.all),
    days,
    updatedAt: Number(r.updatedAt) || 0,
  }
}

export type PlanSource = 'family' | 'school' | 'none'
/** The plan in use for a week: the family's own copy wins, then the school copy, else an empty plan. */
export async function getWeeklyAssignments(weekOf: string): Promise<{ plan: WeeklyAssignments; source: PlanSource }> {
  const store = getStore()
  const fam = normalizeWeek(await store.get(familyAssignmentsKey(weekOf)), weekOf)
  if (fam) return { plan: fam, source: 'family' }
  const org = normalizeWeek(await store.get(schoolAssignmentsKey(weekOf)), weekOf)
  if (org) return { plan: org, source: 'school' }
  return { plan: emptyWeek(weekOf), source: 'none' }
}

const stamped = (p: WeeklyAssignments) => ({ ...p, updatedAt: Date.now() })
export async function saveFamilyAssignments(p: WeeklyAssignments): Promise<void> {
  await getStore().set(familyAssignmentsKey(p.weekOf), stamped(p))
}
export async function saveSchoolAssignments(p: WeeklyAssignments): Promise<void> {
  await getStore().set(schoolAssignmentsKey(p.weekOf), stamped(p))
}
/** Drop the family's own copy so the school copy (or nothing) shows again. */
export async function clearFamilyAssignments(weekOf: string): Promise<void> {
  await getStore().del(familyAssignmentsKey(weekOf))
}

/** Items for one day of the plan (empty outside the schedule). */
export function itemsForDay(p: WeeklyAssignments, day: DayId): AssignmentItem[] {
  if (!daysFor(p.schedule).some((d) => d.id === day)) return []
  return p.sameForWeek ? p.all : (p.days[day] ?? [])
}

export function setDayItems(p: WeeklyAssignments, day: DayId, items: AssignmentItem[]): WeeklyAssignments {
  if (p.sameForWeek) return { ...p, all: items }
  return { ...p, days: { ...p.days, [day]: items } }
}

export function addItem(items: AssignmentItem[], item: AssignmentItem): AssignmentItem[] {
  return items.some((i) => i.kind === item.kind && i.value === item.value) ? items : [...items, item]
}

/** Turn "same for whole week" on (every day gets the chosen day's items, or the first day that has any) or off (each day keeps a copy). */
export function setSameForWeek(p: WeeklyAssignments, on: boolean, fromDay?: DayId): WeeklyAssignments {
  if (on === p.sameForWeek) return p
  if (on) {
    const chosen = fromDay ? itemsForDay(p, fromDay) : []
    const first = chosen.length ? chosen : (daysFor(p.schedule).map((d) => p.days[d.id] ?? []).find((x) => x.length) ?? p.all)
    return { ...p, sameForWeek: true, all: [...first] }
  }
  const days: WeeklyAssignments['days'] = {}
  for (const d of DAYS) days[d.id] = [...p.all]
  return { ...p, sameForWeek: false, days }
}

/** Copy a plan onto another week ("Repeat this week"). */
export function copyToWeek(p: WeeklyAssignments, weekOf: string): WeeklyAssignments {
  return { ...p, weekOf, all: [...p.all], days: Object.fromEntries(Object.entries(p.days).map(([k, v]) => [k, [...(v ?? [])]])) }
}

export const hasAnyItems = (p: WeeklyAssignments) => p.sameForWeek ? p.all.length > 0 : daysFor(p.schedule).some((d) => (p.days[d.id] ?? []).length > 0)

/**
 * What to practice today. On a school day of the schedule: that day. On a weekend (or a Friday in a Mon–Thu week):
 * the next school day's plan, from next week when needed.
 */
export async function getTodaysAssignment(now = new Date()): Promise<{ plan: WeeklyAssignments; day: DayId; items: AssignmentItem[]; isToday: boolean; date: Date }> {
  const today = dayIdOf(now)
  const weekOf = mondayOf(now)
  const { plan } = await getWeeklyAssignments(weekOf)
  if (today && daysFor(plan.schedule).some((d) => d.id === today)) return { plan, day: today, items: itemsForDay(plan, today), isToday: true, date: now }
  // next school day
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  for (let i = 0; i < 7; i++) {
    next.setDate(next.getDate() + 1)
    const id = dayIdOf(next)
    if (!id) continue
    const wk = mondayOf(next)
    const p = wk === weekOf ? plan : (await getWeeklyAssignments(wk)).plan
    if (!daysFor(p.schedule).some((d) => d.id === id)) continue
    // Next week has nothing yet: keep showing this week's plan (its last school day) instead of an empty next week.
    if (wk !== weekOf && !hasAnyItems(p) && hasAnyItems(plan)) {
      const last = daysFor(plan.schedule).slice(-1)[0].id
      return { plan, day: last, items: itemsForDay(plan, last), isToday: false, date: now }
    }
    return { plan: p, day: id, items: itemsForDay(p, id), isToday: false, date: next }
  }
  return { plan, day: 'mon', items: [], isToday: false, date: now }
}
