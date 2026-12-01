import { describe, it, expect, beforeEach } from 'vitest'
import { FakeServer } from '../../test/fakeSupabase'
import { SupabaseStorage } from './supabaseStorage'
import { decide, scopeOf, SyncedStore } from './syncedStore'
import { MemoryStore } from '../storage/store'

const A = 'aaaaaaaa-0000-0000-0000-000000000001'
const B = 'bbbbbbbb-0000-0000-0000-000000000002'
const ADMIN = 'cccccccc-0000-0000-0000-000000000003'

let clock = 0
const now = () => new Date(Date.UTC(2026, 10, 30, 10, 0, 0) + clock++ * 1000).toISOString()

function device(server: FakeServer, uid: string | null, isAdmin = false) {
  const client = server.client(uid)
  const store = new SyncedStore(new MemoryStore(), { now, pushDelayMs: 0, isAdmin, isOnline: () => !server.offline })
  if (uid) store.setRemote('family', new SupabaseStorage(client, 'family', uid))
  store.setRemote('org', new SupabaseStorage(client, 'org', uid))
  return store
}

describe('SupabaseStorage (KVStore over a mocked Supabase client)', () => {
  let server: FakeServer
  beforeEach(() => { server = new FakeServer(); clock = 0 })

  it('get / set / del / keys round-trip through kv_put', async () => {
    const s = new SupabaseStorage(server.client(A), 'family', A)
    await s.set('phrases', [{ text: 'Are you thirsty?', uses: 3 }])
    await s.set('confusion:1', { phrase: 'x' })
    await s.set('confusion_2', { phrase: 'y' })
    expect(await s.get('phrases')).toEqual([{ text: 'Are you thirsty?', uses: 3 }])
    expect(await s.keys('confusion:')).toEqual(['confusion:1']) // "_" is not treated as a wildcard
    await s.del('phrases')
    expect(await s.get('phrases')).toBeUndefined()
    expect(server.family.get(`${A}|phrases`)?.deleted).toBe(true) // tombstone, not a hard delete
  })

  it('uploads blobs (child photos) to the parent folder and restores them', async () => {
    const s = new SupabaseStorage(server.client(A), 'family', A)
    const photo = new Blob(['jpeg-bytes'], { type: 'image/jpeg' })
    await s.set(`children:${A}`, [{ name: 'Jayden', sex: 'boy', photo }])
    const stored = server.family.get(`${A}|children:${A}`)!.value as { photo: { __blob: string } }[]
    expect(stored[0].photo.__blob).toMatch(new RegExp(`^family/${A}/[0-9a-f]{64}$`))
    const fresh = new SupabaseStorage(server.client(A), 'family', A) // e.g. a second device
    const kids = await fresh.get<{ photo: Blob }[]>(`children:${A}`)
    expect(kids![0].photo).toBeInstanceOf(Blob)
    expect(kids![0].photo.size).toBe(photo.size)
  })

  it('puts org media in public/ or private/ folders by key', async () => {
    server.admins.add(ADMIN)
    const s = new SupabaseStorage(server.client(ADMIN), 'org', ADMIN)
    expect(s.folderFor('clip:HUNGRY')).toBe('org/public')
    expect(s.folderFor('public:signers')).toBe('org/public')
    expect(s.folderFor('signer-sessions')).toBe('org/private')
  })

  it('rejects older writes (last write wins on the server)', async () => {
    const s = new SupabaseStorage(server.client(A), 'family', A)
    expect(await s.put('phrases', ['new'], '2026-11-30T11:00:00Z')).toBe(true)
    expect(await s.put('phrases', ['old'], '2026-11-30T10:00:00Z')).toBe(false)
    expect(await s.get('phrases')).toEqual(['new'])
  })
})

describe('conflict rule', () => {
  const m = (updatedAt: string, dirty = false) => ({ updatedAt, dirty, deleted: false })
  it('newer side wins; ties keep local unless it has unsent changes', () => {
    expect(decide(undefined, undefined)).toBe('noop')
    expect(decide(undefined, { updated_at: '2026-01-01T00:00:00Z' })).toBe('take-remote')
    expect(decide(m('2026-01-01T00:00:00Z'), undefined)).toBe('push-local')
    expect(decide(m('2026-01-01T00:00:00Z'), { updated_at: '2026-01-02T00:00:00Z' })).toBe('take-remote')
    expect(decide(m('2026-01-03T00:00:00Z'), { updated_at: '2026-01-02T00:00:00+00:00' })).toBe('push-local')
    expect(decide(m('2026-01-02T00:00:00.000Z'), { updated_at: '2026-01-02T00:00:00+00:00' })).toBe('noop')
    expect(decide(m('2026-01-02T00:00:00.000Z', true), { updated_at: '2026-01-02T00:00:00+00:00' })).toBe('push-local')
  })
  it('routes keys to the right scope', () => {
    expect(scopeOf('children:abc')).toBe('family')
    expect(scopeOf('phrases')).toBe('family')
    expect(scopeOf('lessons:week:1')).toBe('family')
    expect(scopeOf('lessons:progress:c1')).toBe('family')
    expect(scopeOf('public:lessons:week:1')).toBe('org')
    expect(scopeOf('confusion:cf_1')).toBe('family')
    expect(scopeOf('tracing:c1:tr_1')).toBe('family')
    expect(scopeOf('photo:mcdonald-s')).toBe('family')
    expect(scopeOf('signer-payouts')).toBe('org')
    expect(scopeOf('clip:HUNGRY')).toBe('org')
    expect(scopeOf('signer-activity')).toBe('local')
    expect(scopeOf('session')).toBe('local')
    expect(scopeOf('__meta:phrases')).toBe('local')
  })
})

describe('SyncedStore: two devices, one family', () => {
  let server: FakeServer
  beforeEach(() => { server = new FakeServer(); clock = 0 })

  it('a child profile added on the tablet shows up on the phone after pull', async () => {
    const tablet = device(server, A), phone = device(server, A)
    await tablet.set(`children:${A}`, [{ name: 'Eva', sex: 'girl' }])
    await tablet.push()
    await phone.pull()
    expect(await phone.get(`children:${A}`)).toEqual([{ name: 'Eva', sex: 'girl' }])
  })

  it('concurrent edits: the later write wins on both devices', async () => {
    const tablet = device(server, A), phone = device(server, A)
    await tablet.set('phrases', [{ text: 'tablet version' }])   // earlier
    await phone.set('phrases', [{ text: 'phone version' }])     // later
    await phone.push()
    await tablet.push()  // older: server keeps phone's
    await tablet.pull()
    expect(await tablet.get('phrases')).toEqual([{ text: 'phone version' }])
    expect(await server.client(A).from('family_kv').select('key').then((r) => (r.data as unknown[]).length)).toBe(1)
  })

  it('append-only events from both devices are all kept', async () => {
    const tablet = device(server, A), phone = device(server, A)
    await tablet.set('confusion:t1', { phrase: 'Are you hungry?' })
    await phone.set('confusion:p1', { phrase: 'Do you need help?' })
    await tablet.push(); await phone.push()
    await tablet.pull(); await phone.pull()
    expect(await tablet.keys('confusion:')).toEqual(expect.arrayContaining(['confusion:t1', 'confusion:p1']))
    expect(await phone.keys('confusion:')).toHaveLength(2)
  })

  it('deletes propagate as tombstones', async () => {
    const tablet = device(server, A), phone = device(server, A)
    await tablet.set('photo:park', new Blob(['p']))
    await tablet.push(); await phone.pull()
    expect(await phone.get('photo:park')).toBeInstanceOf(Blob)
    await tablet.del('photo:park'); await tablet.push(); await phone.pull()
    expect(await phone.get('photo:park')).toBeUndefined()
  })

  it('offline: writes stay local and dirty, then upload when back online', async () => {
    const tablet = device(server, A)
    server.offline = true
    await tablet.set('phrases', [{ text: 'made offline' }])
    await tablet.push()
    expect((await tablet.meta('phrases'))?.dirty).toBe(true)
    expect(server.family.size).toBe(0)
    server.offline = false
    await tablet.push()
    expect((await tablet.meta('phrases'))?.dirty).toBe(false)
    expect(server.family.get(`${A}|phrases`)?.value).toEqual([{ text: 'made offline' }])
  })

  it('data made before signing in is adopted, but never overwrites newer cloud data', async () => {
    const phone = device(server, A)
    await phone.set('phrases', [{ text: 'cloud' }]); await phone.push()
    const local = new MemoryStore()
    await local.set('phrases', [{ text: 'old demo data' }])
    await local.set(`children:${A}`, [{ name: 'Jayden', sex: 'boy' }])
    const tablet = new SyncedStore(local, { now, pushDelayMs: 0, isOnline: () => true })
    tablet.setRemote('family', new SupabaseStorage(server.client(A), 'family', A))
    await tablet.pull()
    expect(await tablet.get('phrases')).toEqual([{ text: 'cloud' }])
    expect(server.family.get(`${A}|children:${A}`)?.value).toEqual([{ name: 'Jayden', sex: 'boy' }])
  })

  it('local-only keys never leave the device', async () => {
    const tablet = device(server, A)
    await tablet.set('signer-activity', { x: 1 })
    await tablet.set('session', 'someone@example.com')
    await tablet.push()
    expect(server.rpcCalls).toBe(0)
  })

  it('families are isolated, and sign-out clears family data from the device', async () => {
    const a = device(server, A)
    await a.set(`children:${A}`, [{ name: 'Jayden' }]); await a.push()
    const b = device(server, B)
    await b.pull()
    expect(await b.keys('children:')).toEqual([])
    await a.set('clip:HUNGRY', { gloss: 'HUNGRY' })
    await a.clearFamily()
    expect(await a.keys('children:')).toEqual([])
    expect(await a.get('clip:HUNGRY')).toEqual({ gloss: 'HUNGRY' }) // org content stays
  })
})

describe('SyncedStore: org content and admins', () => {
  let server: FakeServer
  beforeEach(() => { server = new FakeServer(); clock = 0; server.admins.add(ADMIN) })

  it('admins publish; parents and signed-out visitors get only public keys', async () => {
    const admin = device(server, ADMIN, true)
    await admin.set('signers', [{ name: 'Maria', hourlyRate: 140 }])
    await admin.set('signer-payouts', [{ hours: 1, rate: 140 }])
    await admin.set('public:signers', [{ name: 'Maria' }])
    await admin.set('clip:HUNGRY', { gloss: 'HUNGRY', blob: new Blob(['v']) })
    await admin.push()
    expect(server.uploads.some((p) => p.startsWith('org/public/'))).toBe(true)

    const parent = device(server, A)
    await parent.pull()
    expect(await parent.get('public:signers')).toEqual([{ name: 'Maria' }])
    expect(await parent.get('signers')).toBeUndefined()
    expect(await parent.get('signer-payouts')).toBeUndefined()

    const visitor = device(server, null)
    await visitor.pull()
    expect(await visitor.get('public:signers')).toEqual([{ name: 'Maria' }])
    expect(((await visitor.get('clip:HUNGRY')) as { blob: Blob }).blob).toBeInstanceOf(Blob)
  })

  it('non-admins never push org keys', async () => {
    const parent = device(server, A)
    await parent.set('signers', [{ name: 'Sneaky' }])
    await parent.push()
    expect(server.org.size).toBe(0)
    expect(server.rpcCalls).toBe(0)
  })
})
