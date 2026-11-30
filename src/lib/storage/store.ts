/**
 * Storage interface. Everything in Bloom With Me persists through this tiny
 * async key/value contract so the local-first IndexedDB implementation can be
 * swapped for a backend (e.g. Supabase tables + Storage buckets) later without
 * touching feature code. See README "Architecture".
 */
export interface KVStore {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
  del(key: string): Promise<void>
  keys(prefix?: string): Promise<string[]>
}

/** In-memory store, used in tests and as a fallback when IndexedDB is unavailable. */
export class MemoryStore implements KVStore {
  private map = new Map<string, unknown>()
  async get<T>(key: string) {
    const v = this.map.get(key)
    return v === undefined ? undefined : (structuredClone(v) as T)
  }
  async set<T>(key: string, value: T) {
    this.map.set(key, structuredClone(value))
  }
  async del(key: string) {
    this.map.delete(key)
  }
  async keys(prefix = '') {
    return [...this.map.keys()].filter((k) => k.startsWith(prefix))
  }
}

/** IndexedDB-backed store (via idb-keyval). Blobs (photos, sign clips) are stored natively. */
export class IndexedDBStore implements KVStore {
  private storePromise = import('idb-keyval').then((m) => ({ m, store: m.createStore('bloom-with-me', 'kv') }))
  async get<T>(key: string) {
    const { m, store } = await this.storePromise
    return (await m.get(key, store)) as T | undefined
  }
  async set<T>(key: string, value: T) {
    const { m, store } = await this.storePromise
    await m.set(key, value, store)
  }
  async del(key: string) {
    const { m, store } = await this.storePromise
    await m.del(key, store)
  }
  async keys(prefix = '') {
    const { m, store } = await this.storePromise
    return ((await m.keys(store)) as IDBValidKey[]).map(String).filter((k) => k.startsWith(prefix))
  }
}

let current: KVStore | null = null

export function getStore(): KVStore {
  if (!current) current = typeof indexedDB !== 'undefined' ? new IndexedDBStore() : new MemoryStore()
  return current
}

/** Swap the active store (tests, or a future SupabaseStore). */
export function setStore(store: KVStore) {
  current = store
}

export function uid(prefix = ''): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  return prefix + rand
}
