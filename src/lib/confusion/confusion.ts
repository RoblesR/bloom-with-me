import { getStore, uid } from '../storage/store'

/**
 * Confusion signal: a quiet, parent-only record that a phrase may not have landed.
 * Never shown to the child. Used for parent review and quarterly progress / grant reports.
 */
export type ConfusionSignal = 'no-response' | 'quick-exit' | 'repeat'

export interface ConfusionEvent {
  id: string
  childId: string | null
  childName: string
  phrase: string
  timestamp: number
  signal: ConfusionSignal
}

export const NO_RESPONSE_MS = 10_000
export const QUICK_EXIT_MS = 3_000
export const REPEAT_MS = 20_000

type Emit = (e: { phrase: string; signal: ConfusionSignal; timestamp: number }) => void

/** Pure detector: feed it events with timestamps, it emits signals. */
export class ConfusionDetector {
  private last: { phrase: string; at: number; expects: boolean; responded: boolean; flagged: boolean } | null = null
  private emit: Emit
  constructor(emit: Emit) { this.emit = emit }

  onPhrase(phrase: string, t: number, expectsResponse: boolean) {
    const l = this.last
    if (l && !l.responded) {
      if (phrase === l.phrase && t - l.at <= REPEAT_MS) this.emit({ phrase, signal: 'repeat', timestamp: t })
      else if (phrase !== l.phrase && t - l.at < QUICK_EXIT_MS && !l.flagged) this.emit({ phrase: l.phrase, signal: 'quick-exit', timestamp: t })
    }
    this.last = { phrase, at: t, expects: expectsResponse, responded: false, flagged: false }
  }

  onResponse() { if (this.last) this.last.responded = true }

  tick(t: number) {
    const l = this.last
    if (l && l.expects && !l.responded && !l.flagged && t - l.at >= NO_RESPONSE_MS) {
      l.flagged = true
      this.emit({ phrase: l.phrase, signal: 'no-response', timestamp: t })
    }
  }

  onLeave(t: number) {
    const l = this.last
    if (l && !l.responded && !l.flagged && t - l.at < QUICK_EXIT_MS) this.emit({ phrase: l.phrase, signal: 'quick-exit', timestamp: t })
    this.last = null
  }
}

/**
 * One key per event ("confusion:<id>"), append-only, so two devices logging at the same time can
 * never overwrite each other under last-write-wins sync. The legacy single-array key is still read.
 */
const PREFIX = 'confusion:'
const LEGACY_KEY = 'confusion'

export async function logConfusion(e: Omit<ConfusionEvent, 'id'>): Promise<ConfusionEvent> {
  const event = { ...e, id: uid('cf_') }
  await getStore().set(PREFIX + event.id, event)
  return event
}

export async function listConfusion(): Promise<ConfusionEvent[]> {
  const store = getStore()
  const keys = await store.keys(PREFIX)
  const events = (await Promise.all(keys.map((k) => store.get<ConfusionEvent>(k)))).filter(Boolean) as ConfusionEvent[]
  const legacy = (await store.get<ConfusionEvent[]>(LEGACY_KEY)) ?? []
  return [...legacy, ...events].sort((a, b) => a.timestamp - b.timestamp)
}

/** Inclusive date range, using local calendar days ("YYYY-MM-DD"). */
export function inRange(events: ConfusionEvent[], from?: string, to?: string): ConfusionEvent[] {
  const start = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity
  const end = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity
  return events.filter((e) => e.timestamp >= start && e.timestamp <= end).sort((a, b) => a.timestamp - b.timestamp)
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/** CSV: child, phrase, timestamp (ISO 8601), signal type. */
export function toCsv(events: ConfusionEvent[]): string {
  const rows = events.map((e) => [e.childName, e.phrase, new Date(e.timestamp).toISOString(), e.signal].map(csvCell).join(','))
  return ['child,phrase,timestamp,signal', ...rows].join('\n') + '\n'
}
