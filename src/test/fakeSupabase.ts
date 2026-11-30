/**
 * In-memory stand-in for the Supabase client, used ONLY by tests. It emulates the parts the app
 * uses (select/eq/like/maybeSingle, the kv_put LWW function, Storage upload/download) and the
 * migration's RLS rules, so sync logic can be tested without a network.
 */
import type { RemoteRow, SupabaseLike } from '../lib/cloud/supabaseStorage'
import { isPublicOrgKey } from '../lib/cloud/supabaseStorage'

interface Row extends RemoteRow { owner: string | null }

export class FakeServer {
  family = new Map<string, Row>() // `${uid}|${key}`
  org = new Map<string, Row>()
  files = new Map<string, Blob>()
  admins = new Set<string>()
  offline = false
  rpcCalls = 0
  uploads: string[] = []

  client(uid: string | null): SupabaseLike {
    const server = this
    const fail = () => ({ data: null, error: { message: 'Failed to fetch (offline)' } })
    const visible = (table: string): Row[] => {
      if (table === 'family_kv') return [...server.family.values()].filter((r) => uid && r.owner === uid)
      if (table === 'org_kv') return [...server.org.values()].filter((r) => isPublicOrgKey(r.key) || (uid && server.admins.has(uid)))
      if (table === 'admins') return [...server.admins].filter((a) => a === uid).map((a) => ({ user_id: a }) as unknown as Row)
      return []
    }
    const query = (table: string, cols: string) => {
      const filters: ((r: Record<string, unknown>) => boolean)[] = []
      const run = () => {
        if (server.offline) return fail()
        const pick = (r: Record<string, unknown>) => Object.fromEntries(cols.split(',').map((c) => [c.trim(), r[c.trim()]]))
        return { data: visible(table).filter((r) => filters.every((f) => f(r as unknown as Record<string, unknown>))).map((r) => pick(r as unknown as Record<string, unknown>)), error: null }
      }
      const q = {
        eq(col: string, v: unknown) { filters.push((r) => r[col] === v); return q },
        like(col: string, pattern: string) {
          const re = new RegExp('^' + pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$')
          filters.push((r) => re.test(String(r[col]))); return q
        },
        maybeSingle() { const r = run(); return Promise.resolve(r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null }) },
        then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(run()).then(res, rej) },
      }
      return q
    }
    return {
      from: (table: string) => ({ select: (cols: string) => query(table, cols) }),
      rpc: async (fn: string, a: Record<string, unknown>) => {
        server.rpcCalls++
        if (server.offline) return fail()
        if (fn !== 'kv_put') return { data: null, error: { message: 'unknown function' } }
        const scope = a.p_scope as string
        const key = a.p_key as string
        if (scope === 'family' && !uid) return { data: null, error: { message: 'not signed in', code: '42501' } }
        if (scope === 'org' && !(uid && server.admins.has(uid))) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } }
        const map = scope === 'family' ? server.family : server.org
        const id = scope === 'family' ? `${uid}|${key}` : key
        const existing = map.get(id)
        if (existing && Date.parse(existing.updated_at) >= Date.parse(a.p_updated_at as string)) return { data: false, error: null }
        map.set(id, { key, value: JSON.parse(JSON.stringify(a.p_value)), deleted: a.p_deleted as boolean, updated_at: a.p_updated_at as string, owner: scope === 'family' ? uid : null })
        return { data: true, error: null }
      },
      storage: {
        from: () => ({
          upload: async (path: string, body: Blob) => {
            if (server.offline) return fail()
            const [root, sub] = path.split('/')
            const ok = (root === 'family' && sub === uid) || (root === 'org' && !!uid && server.admins.has(uid))
            if (!ok) return { data: null, error: { message: 'new row violates row-level security policy' } }
            server.files.set(path, body); server.uploads.push(path)
            return { data: { path }, error: null }
          },
          download: async (path: string) => {
            if (server.offline) return fail() as { data: null; error: { message: string } }
            const [root, sub] = path.split('/')
            const ok = (root === 'family' && sub === uid) || (root === 'org' && (sub === 'public' || (!!uid && server.admins.has(uid))))
            const f = server.files.get(path)
            if (!ok || !f) return { data: null, error: { message: 'Object not found' } }
            return { data: f, error: null }
          },
        }),
      },
    }
  }
}
