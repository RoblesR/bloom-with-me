import { getStore, uid } from '../storage/store'

/**
 * Tracing progress, one append-only event per completed letter or word
 * ("tracing:<childId>:<id>"), so devices never overwrite each other when syncing.
 */
export interface TracingEvent {
  id: string
  childId: string
  kind: 'letter' | 'word'
  /** The letter or word, uppercase. */
  value: string
  timestamp: number
}

const prefix = (childId: string) => `tracing:${childId}:`

export async function recordTracing(childId: string | null | undefined, kind: TracingEvent['kind'], value: string, at = Date.now()) {
  const id = uid('tr_')
  const ev: TracingEvent = { id, childId: childId ?? 'none', kind, value: value.toUpperCase(), timestamp: at }
  await getStore().set(prefix(ev.childId) + id, ev)
  return ev
}

export async function listTracing(childId?: string): Promise<TracingEvent[]> {
  const store = getStore()
  const keys = await store.keys(childId ? prefix(childId) : 'tracing:')
  const all = (await Promise.all(keys.map((k) => store.get<TracingEvent>(k)))).filter(Boolean) as TracingEvent[]
  return all.sort((a, b) => a.timestamp - b.timestamp)
}

export interface TracingSummary { childId: string; letters: number; words: number; distinctWords: string[]; lastAt: number | null }

export function summarizeTracing(events: TracingEvent[]): TracingSummary[] {
  const by = new Map<string, TracingSummary>()
  for (const e of events) {
    const s = by.get(e.childId) ?? { childId: e.childId, letters: 0, words: 0, distinctWords: [], lastAt: null }
    if (e.kind === 'letter') s.letters++
    else { s.words++; if (!s.distinctWords.includes(e.value)) s.distinctWords.push(e.value) }
    s.lastAt = Math.max(s.lastAt ?? 0, e.timestamp)
    by.set(e.childId, s)
  }
  return [...by.values()]
}
