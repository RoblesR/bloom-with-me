import type { KVStore } from '../storage/store'
import type { RemoteRow, Scope, SupabaseStorage } from './supabaseStorage'

/**
 * Local-first sync.
 *  - Reads and writes always hit the local store (IndexedDB) first, so the app works offline.
 *  - Each synced key carries local metadata { updatedAt, dirty, deleted }.
 *  - push(): sends dirty keys to Supabase via kv_put (server keeps the newest updated_at).
 *  - pull(): on sign-in (and when the app opens), fetches rows and keeps the newer side per key.
 * Conflict rule: LAST WRITE WINS PER KEY, by updated_at (the writing device's clock).
 * Append-only data (confusion events, tracing progress) uses one key per event, so nothing is lost.
 */
export type SyncScope = Scope | 'local'

/** Which keys sync where. Anything not listed stays on this device only. */
export function scopeOf(key: string): SyncScope {
  if (key.startsWith('__')) return 'local'
  if (key === 'phrases' || key.startsWith('children:') || key.startsWith('confusion') || key.startsWith('photo:') || key.startsWith('parentphoto:') || key.startsWith('cardlock:') || key.startsWith('cardanim:') || key.startsWith('cardneon:') || key.startsWith('carddef:') || key.startsWith('familyclip:') || key.startsWith('tracing:') || key.startsWith('avatarpref:') || key.startsWith('lessons:')) return 'family'
  if (key === 'signers' || key === 'signer-sessions' || key === 'signer-payouts' || key.startsWith('public:') || key.startsWith('clip:')) return 'org'
  return 'local' // e.g. demo-auth keys, signer-activity counters, settings
}

export interface Meta { updatedAt: string; dirty: boolean; deleted: boolean }
export type Decision = 'take-remote' | 'push-local' | 'noop'

const EPOCH = '1970-01-01T00:00:00.000Z'
const t = (iso: string) => Date.parse(iso)

/** Pure conflict rule: newer updated_at wins; ties keep what we have. */
export function decide(local: Meta | undefined, remote: Pick<RemoteRow, 'updated_at'> | undefined): Decision {
  if (!remote) return local ? 'push-local' : 'noop'
  if (!local) return 'take-remote'
  const l = t(local.updatedAt), r = t(remote.updated_at)
  if (r > l) return 'take-remote'
  if (l > r) return 'push-local'
  return local.dirty ? 'push-local' : 'noop'
}

export type SyncStatus = 'local-only' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface SyncedStoreOptions {
  isAdmin?: boolean
  now?: () => string
  /** Debounce for automatic pushes after writes; 0 disables auto-push (tests call push()). */
  pushDelayMs?: number
  onStatus?: (s: SyncStatus, detail?: string) => void
  isOnline?: () => boolean
}

const META = '__meta:'

export class SyncedStore implements KVStore {
  private local: KVStore
  private remotes: Partial<Record<Scope, SupabaseStorage | null>> = {}
  private opts: Required<Omit<SyncedStoreOptions, 'onStatus'>> & Pick<SyncedStoreOptions, 'onStatus'>
  private timer: ReturnType<typeof setTimeout> | null = null
  private pushing: Promise<void> | null = null
  private errors = new Map<string, string>()

  constructor(local: KVStore, opts: SyncedStoreOptions = {}) {
    this.local = local
    this.opts = {
      isAdmin: opts.isAdmin ?? false,
      now: opts.now ?? (() => new Date().toISOString()),
      pushDelayMs: opts.pushDelayMs ?? 800,
      onStatus: opts.onStatus,
      isOnline: opts.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false),
    }
  }

  /** Attach/detach remotes: family needs a signed-in parent; org works signed-out (public reads). */
  setRemote(scope: Scope, remote: SupabaseStorage | null) { this.remotes[scope] = remote }
  setAdmin(isAdmin: boolean) { this.opts.isAdmin = isAdmin }

  private canPush(scope: SyncScope) {
    if (scope === 'family') return !!this.remotes.family
    if (scope === 'org') return !!this.remotes.org && this.opts.isAdmin
    return false
  }

  private status(s: SyncStatus, d?: string) { this.opts.onStatus?.(s, d) }

  async meta(key: string) { return this.local.get<Meta>(META + key) }
  /** The server's last refusal for this key (cleared when a push succeeds). */
  errorFor(key: string) { return this.errors.get(key) }
  /** Throw away an unsent local write (e.g. the server refused it) so the next pull restores the server's copy. */
  async discard(key: string) {
    await this.local.del(key)
    await this.local.del(META + key)
    this.errors.delete(key)
  }

  // ── KVStore (always local-first) ──
  get<T>(key: string) { return this.local.get<T>(key) }

  async set<T>(key: string, value: T) {
    await this.local.set(key, value)
    if (scopeOf(key) !== 'local') {
      await this.local.set<Meta>(META + key, { updatedAt: this.opts.now(), dirty: true, deleted: false })
      this.schedulePush()
    }
  }

  async del(key: string) {
    await this.local.del(key)
    if (scopeOf(key) !== 'local') {
      await this.local.set<Meta>(META + key, { updatedAt: this.opts.now(), dirty: true, deleted: true })
      this.schedulePush()
    }
  }

  async keys(prefix = '') {
    return (await this.local.keys(prefix)).filter((k) => !k.startsWith('__'))
  }

  // ── sync ──
  schedulePush() {
    if (!this.opts.pushDelayMs) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => { this.push().catch(() => {}) }, this.opts.pushDelayMs)
  }

  /** Sends every dirty key we're allowed to write. Safe to call any time; failed keys stay dirty. */
  async push(): Promise<void> {
    if (this.pushing) return this.pushing
    this.pushing = (async () => {
      if (!this.opts.isOnline()) { this.status('offline'); return }
      const metaKeys = await this.local.keys(META)
      let failed = 0
      let pushed = 0
      for (const mk of metaKeys) {
        const key = mk.slice(META.length)
        const scope = scopeOf(key)
        const m = await this.local.get<Meta>(mk)
        if (!m?.dirty || !this.canPush(scope)) continue
        if (pushed === 0) this.status('syncing')
        try {
          const value = m.deleted ? null : await this.local.get(key)
          await this.remotes[scope as Scope]!.put(key, value, m.updatedAt, m.deleted)
          // Accepted, or the server already had something newer (the next pull brings it down).
          const latest = await this.local.get<Meta>(mk)
          if (latest && latest.updatedAt === m.updatedAt) await this.local.set<Meta>(mk, { ...latest, dirty: false })
          pushed++
          this.errors.delete(key)
        } catch (e) {
          failed++
          this.errors.set(key, (e as Error).message)
          if (!this.opts.isOnline()) { this.status('offline'); return }
          this.status('error', (e as Error).message)
        }
      }
      if (!failed) this.status('synced')
    })().finally(() => { this.pushing = null })
    return this.pushing
  }

  /**
   * Fetches remote rows and merges per key (last write wins), then pushes whatever is newer locally.
   * Local values with no metadata (e.g. made before signing in) are adopted with an old timestamp,
   * so they upload only if the server has nothing for that key.
   */
  async pull(): Promise<{ took: string[] }> {
    if (!this.opts.isOnline()) { this.status('offline'); return { took: [] } }
    this.status('syncing')
    const took: string[] = []
    try {
      for (const scope of ['family', 'org'] as Scope[]) {
        const remote = this.remotes[scope]
        if (!remote) continue
        const rows = await remote.rows()
        const seen = new Set<string>()
        for (const row of rows) {
          if (scopeOf(row.key) !== scope) continue
          seen.add(row.key)
          const localMeta = await this.local.get<Meta>(META + row.key)
          const d = decide(localMeta, row)
          if (d === 'take-remote') {
            if (row.deleted) await this.local.del(row.key)
            else await this.local.set(row.key, await remote.decode(row.value))
            await this.local.set<Meta>(META + row.key, { updatedAt: row.updated_at, dirty: false, deleted: row.deleted })
            took.push(row.key)
          } else if (d === 'push-local' && localMeta && !localMeta.dirty) {
            await this.local.set<Meta>(META + row.key, { ...localMeta, dirty: true })
          }
        }
        if (this.canPush(scope)) {
          for (const key of await this.local.keys('')) {
            if (key.startsWith('__') || scopeOf(key) !== scope || seen.has(key)) continue
            if (!(await this.local.get<Meta>(META + key))) await this.local.set<Meta>(META + key, { updatedAt: EPOCH, dirty: true, deleted: false })
          }
        }
      }
    } catch (e) {
      this.status('error', (e as Error).message)
      throw e
    }
    await this.push()
    return { took }
  }

  /** On sign-out: remove this family's synced data from the device (shared tablets). */
  async clearFamily() {
    for (const key of await this.local.keys('')) {
      const k = key.startsWith(META) ? key.slice(META.length) : key
      if (scopeOf(k) === 'family') await this.local.del(key)
    }
  }
}
