import type { PictogramId } from '../board/concepts'
import type { RosterStudent } from './types'

/** Pictures a child can pick as their favorite (no restroom, yes/no or "hurt" icons). */
export const PICTURE_OPTIONS: PictogramId[] = ['food', 'drink', 'play', 'outside', 'car', 'home', 'school', 'sleep', 'talk']

/** Only students whose parent consented, alphabetical by first name. (RLS enforces this server-side too.) */
export function visibleRoster(students: RosterStudent[]): RosterStudent[] {
  return students.filter((s) => s.parentConsent).sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export function callUpLine(name: string): string {
  return `Hey ${name.trim()}, come show what you learned!`
}

/** Four choices including the child's picture, in a stable shuffled order for this seed. */
export function pictureChoices(answer: PictogramId, seed: number, count = 4): PictogramId[] {
  let x = (Math.abs(Math.floor(seed)) % 2147483646) + 1
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647
  const others = PICTURE_OPTIONS.filter((p) => p !== answer)
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [others[i], others[j]] = [others[j], others[i]] }
  const picks = [answer, ...others.slice(0, count - 1)]
  for (let i = picks.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [picks[i], picks[j]] = [picks[j], picks[i]] }
  return picks
}

export type Pick = { kind: 'session'; student: RosterStudent } | { kind: 'picture-check'; student: RosterStudent; choices: PictogramId[] }

/** What happens when a child taps a roster card. */
export function selectStudent(student: RosterStudent, seed = Date.now()): Pick {
  return student.picturePassword
    ? { kind: 'picture-check', student, choices: pictureChoices(student.picturePassword, seed) }
    : { kind: 'session', student }
}

export const checkPicture = (student: RosterStudent, picked: PictogramId) => student.picturePassword === picked
