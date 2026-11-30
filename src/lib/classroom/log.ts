import type { Demonstration, RosterStudent } from './types'

export const startOfDay = (now: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime() }
/** Weeks start Monday (school week), local time. */
export const startOfWeek = (now: number) => { const d = new Date(startOfDay(now)); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return d.getTime() }

export interface AttendanceRow {
  student: RosterStudent
  today: number
  week: number
  lastAt: number | null
  lastOutcome: Demonstration['outcome'] | null
}
export interface Attendance { rows: AttendanceRow[]; notYetToday: RosterStudent[]; notYetThisWeek: RosterStudent[] }

/** Who has and hasn't gone up today and this week. Counts sessions (a session = demos within 30 min). */
export function attendance(students: RosterStudent[], demos: Demonstration[], now = Date.now()): Attendance {
  const day = startOfDay(now), week = startOfWeek(now)
  const rows = students.map((student) => {
    const mine = demos.filter((d) => d.childId === student.childId && d.classroomId === student.classroomId).sort((a, b) => a.at - b.at)
    const sessions: number[] = []
    for (const d of mine) if (!sessions.length || d.at - sessions[sessions.length - 1] > 30 * 60_000) sessions.push(d.at); else sessions[sessions.length - 1] = d.at
    const last = mine[mine.length - 1]
    return {
      student,
      today: sessions.filter((t) => t >= day).length,
      week: sessions.filter((t) => t >= week).length,
      lastAt: last?.at ?? null,
      lastOutcome: last?.outcome ?? null,
    }
  })
  return {
    rows,
    notYetToday: rows.filter((r) => r.today === 0).map((r) => r.student),
    notYetThisWeek: rows.filter((r) => r.week === 0).map((r) => r.student),
  }
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const localTime = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }

export function demosToCsv(demos: Demonstration[], students: RosterStudent[]): string {
  const name = new Map(students.map((s) => [s.childId, s.displayName]))
  const rows = [...demos].sort((a, b) => a.at - b.at).map((d) =>
    [localDate(d.at), localTime(d.at), name.get(d.childId) ?? '(removed)', d.activity, d.items.join('; '), d.outcome].map(cell).join(','))
  return ['date,time,student,activity,items,outcome', ...rows].join('\n')
}
