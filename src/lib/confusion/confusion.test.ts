import { describe, it, expect, beforeEach } from 'vitest'
import { ConfusionDetector, inRange, listConfusion, logConfusion, toCsv, NO_RESPONSE_MS, type ConfusionEvent } from './confusion'
import { MemoryStore, setStore } from '../storage/store'

function run() {
  const out: { phrase: string; signal: string }[] = []
  const d = new ConfusionDetector((e) => out.push({ phrase: e.phrase, signal: e.signal }))
  return { d, out }
}

describe('ConfusionDetector', () => {
  it('flags no response to a question, once', () => {
    const { d, out } = run()
    d.onPhrase('Are you hungry?', 0, true)
    d.tick(NO_RESPONSE_MS - 1)
    expect(out).toEqual([])
    d.tick(NO_RESPONSE_MS); d.tick(NO_RESPONSE_MS + 5000)
    expect(out).toEqual([{ phrase: 'Are you hungry?', signal: 'no-response' }])
  })
  it('does not flag when the child responds', () => {
    const { d, out } = run()
    d.onPhrase('Are you hungry?', 0, true)
    d.onResponse()
    d.tick(60_000); d.onLeave(61_000)
    expect(out).toEqual([])
  })
  it('flags tapping away fast and leaving fast', () => {
    const { d, out } = run()
    d.onPhrase('Are you tired?', 0, true)
    d.onPhrase('Do you want to play?', 1000, true)
    d.onLeave(1500)
    expect(out).toEqual([{ phrase: 'Are you tired?', signal: 'quick-exit' }, { phrase: 'Do you want to play?', signal: 'quick-exit' }])
  })
  it('flags repeats of the same phrase', () => {
    const { d, out } = run()
    d.onPhrase('Do you need help?', 0, true)
    d.onPhrase('Do you need help?', 5000, true)
    expect(out).toEqual([{ phrase: 'Do you need help?', signal: 'repeat' }])
  })
  it('statements without a response do not count as no-response', () => {
    const { d, out } = run()
    d.onPhrase('Time to go home.', 0, false)
    d.tick(60_000)
    expect(out).toEqual([])
  })
})

describe('confusion log + CSV', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('persists, filters by date range, exports CSV', async () => {
    const t = (d: string) => new Date(`${d}T10:00:00`).getTime()
    await logConfusion({ childId: 'c1', childName: 'Jayden', phrase: 'Are you hungry?', timestamp: t('2026-10-01'), signal: 'no-response' })
    await logConfusion({ childId: 'c2', childName: 'Eva', phrase: 'Want "juice", or milk?', timestamp: t('2026-12-15'), signal: 'repeat' })
    const all = await listConfusion()
    const q4 = inRange(all, '2026-10-01', '2026-12-31')
    expect(q4).toHaveLength(2)
    expect(inRange(all, '2026-12-01', '2026-12-31').map((e: ConfusionEvent) => e.childName)).toEqual(['Eva'])
    const csv = toCsv(q4).split('\n')
    expect(csv[0]).toBe('child,phrase,timestamp,signal')
    expect(csv[1]).toMatch(/^Jayden,Are you hungry\?,2026-10-01T\d\d:00:00.000Z,no-response$/)
    expect(csv[2]).toContain('"Want ""juice"", or milk?"')
  })
})
