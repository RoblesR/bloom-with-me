import type { KVStore } from '../storage/store'

/**
 * SupabaseStorage: the KVStore interface backed by Supabase tables (family_kv / org_kv) and the
 * "bloom-media" Storage bucket. Blobs inside values (child photos, sign clips, signer videos) are
 * uploaded to Storage and replaced by {"__blob": path} markers; reading restores them.
 *
 * Writes go through the kv_put() SQL function, which only applies a write if its updated_at is
 * newer than what the server has (last-write-wins). Row Level Security does the access control.
 */
export type Scope = 'family' | 'org'

export interface RemoteRow { key: string; value: unknown; deleted: boolean; updated_at: string }

interface Result<T> { data: T | null; error: { message: string; code?: string; statusCode?: string | number } | null }
interface QueryLike<T> extends PromiseLike<Result<T>> {
  eq(col: string, v: unknown): QueryLike<T>
  like(col: string, pattern: string): QueryLike<T>
  maybeSingle(): PromiseLike<Result<T extends (infer U)[] ? U : T>>
}

/** The small slice of the Supabase client this adapter uses (makes it easy to mock in tests). */
export interface SupabaseLike {
  from(table: string): { select<T = Record<string, unknown>[]>(cols: string): QueryLike<T> }
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<Result<unknown>>
  storage: {
    from(bucket: string): {
      upload(path: string, body: Blob, opts?: { upsert?: boolean; contentType?: string }): PromiseLike<Result<unknown>>
      download(path: string): PromiseLike<Result<Blob>>
    }
  }
}

export const BUCKET = 'bloom-media'
const TABLE: Record<Scope, string> = { family: 'family_kv', org: 'org_kv' }

/** Org keys everyone may read (mirrors org_key_is_public() in the migration). */
export const isPublicOrgKey = (key: string) => key.startsWith('public:') || key.startsWith('clip:')

interface BlobRef { __blob: string; type?: string }
const isBlobRef = (v: unknown): v is BlobRef => !!v && typeof v === 'object' && typeof (v as BlobRef).__blob === 'string'
const isBlob = (v: unknown): v is Blob => typeof Blob !== 'undefined' && v instanceof Blob

async function blobBytes(b: Blob): Promise<ArrayBuffer> {
  if (typeof b.arrayBuffer === 'function') return b.arrayBuffer()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer)
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(b)
  })
}

export async function hashBlob(b: Blob): Promise<string> {
  const bytes = await blobBytes(b)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

function throwIf(error: Result<unknown>['error'], what: string) {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export class SupabaseStorage implements KVStore {
  private client: SupabaseLike
  readonly scope: Scope
  private uid: string | null
  private uploaded = new Set<string>()
  private downloaded = new Map<string, Blob>()
  private pathOf = new WeakMap<Blob, string>()

  constructor(client: SupabaseLike, scope: Scope, uid: string | null) {
    this.client = client
    this.scope = scope
    this.uid = uid
    if (scope === 'family' && !uid) throw new Error('family scope needs a signed-in user id')
  }

  private table() { return this.client.from(TABLE[this.scope]) }

  /** Storage folder for a key's media: family/<uid>/, org/public/ or org/private/. */
  folderFor(key: string): string {
    if (this.scope === 'family') return `family/${this.uid}`
    return `org/${isPublicOrgKey(key) ? 'public' : 'private'}`
  }

  async encode(key: string, value: unknown): Promise<unknown> {
    if (isBlob(value)) {
      const path = `${this.folderFor(key)}/${await hashBlob(value)}`
      if (!this.uploaded.has(path)) {
        const { error } = await this.client.storage.from(BUCKET).upload(path, value, { upsert: true, contentType: value.type || undefined })
        // Same content already uploaded is fine (paths are content hashes).
        if (error && !/exists|duplicate/i.test(error.message)) throwIf(error, `upload ${path}`)
        this.uploaded.add(path)
      }
      this.pathOf.set(value, path)
      this.downloaded.set(path, value)
      return { __blob: path, type: value.type } satisfies BlobRef
    }
    if (Array.isArray(value)) return Promise.all(value.map((v) => this.encode(key, v)))
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = await this.encode(key, v)
      return out
    }
    return value
  }

  async decode(value: unknown): Promise<unknown> {
    if (isBlobRef(value)) {
      const cached = this.downloaded.get(value.__blob)
      if (cached) return cached
      const { data, error } = await this.client.storage.from(BUCKET).download(value.__blob)
      throwIf(error, `download ${value.__blob}`)
      const blob = data ?? new Blob([])
      this.downloaded.set(value.__blob, blob)
      this.uploaded.add(value.__blob)
      return blob
    }
    if (Array.isArray(value)) return Promise.all(value.map((v) => this.decode(v)))
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(value)) out[k] = await this.decode(v)
      return out
    }
    return value
  }

  /** Last-write-wins put. Returns true if the server accepted it, false if it already had newer data. */
  async put(key: string, value: unknown, updatedAt: string, deleted = false): Promise<boolean> {
    const encoded = deleted ? null : await this.encode(key, value)
    const { data, error } = await this.client.rpc('kv_put', { p_scope: this.scope, p_key: key, p_value: encoded, p_deleted: deleted, p_updated_at: updatedAt })
    throwIf(error, `kv_put ${key}`)
    return data === true
  }

  /** All rows this user may read (RLS filters), values still encoded. */
  async rows(): Promise<RemoteRow[]> {
    const { data, error } = await this.table().select<RemoteRow[]>('key,value,deleted,updated_at')
    throwIf(error, `read ${TABLE[this.scope]}`)
    return data ?? []
  }

  // ── KVStore ──
  async get<T>(key: string): Promise<T | undefined> {
    const { data, error } = await this.table().select<RemoteRow[]>('key,value,deleted,updated_at').eq('key', key).maybeSingle()
    throwIf(error, `get ${key}`)
    if (!data || data.deleted) return undefined
    return (await this.decode(data.value)) as T
  }
  async set<T>(key: string, value: T) { await this.put(key, value, new Date().toISOString(), false) }
  async del(key: string) { await this.put(key, null, new Date().toISOString(), true) }
  async keys(prefix = ''): Promise<string[]> {
    const { data, error } = await this.table().select<{ key: string }[]>('key').eq('deleted', false).like('key', `${prefix}%`)
    throwIf(error, `keys ${prefix}`)
    // LIKE treats _ and % as wildcards, so re-check the prefix exactly.
    return (data ?? []).map((r) => r.key).filter((k) => k.startsWith(prefix))
  }
}
