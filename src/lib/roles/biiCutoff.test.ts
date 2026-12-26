import { describe, expect, it } from 'vitest'
import { cutoffAt, defaultBiiSessionTimes, DEFAULT_BII_CUTOFF, normalizeCutoff, pastBiiCutoff } from './biiCutoff'

describe('BII after-school cutoff', () => {
  it('defaults to 15:30 and rejects a bad time', () => {
    expect(DEFAULT_BII_CUTOFF).toBe('15:30')
    expect(normalizeCutoff('16:05')).toBe('16:05')
    expect(normalizeCutoff('nope')).toBe('15:30')
  })

  it('is day-scoped in local time and never treats a parent or teacher clock as a BII cutoff by itself', () => {
    const morning = new Date(2026, 11, 21, 8, 30).getTime()
    const after = new Date(2026, 11, 21, 15, 31).getTime()
    expect(pastBiiCutoff(morning, '15:30')).toBe(false)
    expect(pastBiiCutoff(after, '15:30')).toBe(true)
    expect(cutoffAt(morning, '15:30')).toBe(new Date(2026, 11, 21, 15, 30).getTime())
    expect(defaultBiiSessionTimes(morning, '15:30')).toEqual({ startAt: morning, endAt: new Date(2026, 11, 21, 15, 30).getTime() })
  })
})
