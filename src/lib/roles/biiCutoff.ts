/** After-school cutoff for BII sessions only. Default 15:30 local time. Never applies to parents or teachers. */

export const DEFAULT_BII_CUTOFF = '15:30'
export const BII_CUTOFF_KEY = 'bloom:bii-cutoff'

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

export function normalizeCutoff(value: string | null | undefined): string {
  const v = (value ?? '').trim()
  return HHMM.test(v) ? v : DEFAULT_BII_CUTOFF
}

export function readBiiCutoff(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string {
  try { return normalizeCutoff(storage?.getItem(BII_CUTOFF_KEY)) } catch { return DEFAULT_BII_CUTOFF }
}

export function writeBiiCutoff(value: string, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string {
  const next = normalizeCutoff(value)
  try { storage?.setItem(BII_CUTOFF_KEY, next) } catch { /* private mode */ }
  return next
}

/** Epoch ms of today's cutoff in local time. */
export function cutoffAt(now: number, cutoff = readBiiCutoff()): number {
  const [h, m] = normalizeCutoff(cutoff).split(':').map(Number)
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0).getTime()
}

export function pastBiiCutoff(now: number, cutoff = readBiiCutoff()): boolean {
  return now >= cutoffAt(now, cutoff)
}

/** Default BII session: now until today's cutoff, or one hour if the cutoff has already passed. */
export function defaultBiiSessionTimes(now = Date.now(), cutoff = readBiiCutoff()): { startAt: number; endAt: number } {
  const end = cutoffAt(now, cutoff)
  if (end > now + 60_000) return { startAt: now, endAt: end }
  return { startAt: now, endAt: now + 3_600_000 }
}
