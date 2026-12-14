import { describe, it, expect, beforeEach } from 'vitest'
import { moveDown, moveUp, reorder } from './order'
import { signerClipsToManifest } from './manifest'
import { FeaturedSignerSource, listPublicSessions, listPublicSigners, listSigners, newSigner, saveSigners, upsertSession, upsertSigner } from './store'
import { CompositeSignSource, ManifestSignSource, planSigns } from '../sign/signSource'
import { MemoryStore, setStore } from '../storage/store'
import type { FeaturedSigner, SignerSession } from './types'

const s = (id: string) => ({ id })

describe('featured signer ordering', () => {
  it('reorders, moves up and down, and ignores out-of-range moves', () => {
    const list = [s('a'), s('b'), s('c')]
    expect(reorder(list, 0, 2).map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(moveUp(list, 'c').map((x) => x.id)).toEqual(['a', 'c', 'b'])
    expect(moveDown(list, 'a').map((x) => x.id)).toEqual(['b', 'a', 'c'])
    expect(moveUp(list, 'a').map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(moveDown(list, 'c').map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })
  it('persists the order', async () => {
    setStore(new MemoryStore())
    const [a, b] = [newSigner('Ana'), newSigner('Ben')]
    await saveSigners([a, b])
    await saveSigners(moveUp(await listSigners(), b.id))
    expect((await listSigners()).map((x) => x.name)).toEqual(['Ben', 'Ana'])
  })
})

function signer(over: Partial<FeaturedSigner> = {}): FeaturedSigner {
  return { ...newSigner('Maria'), id: 's1', release: { status: 'signed', version: 'v1', signedOn: '2026-12-01' }, ...over }
}
function session(over: Partial<SignerSession> = {}): SignerSession {
  return {
    id: 'sess1', signerId: 's1', title: 'Basic words', description: '', date: '2026-12-02', hours: 1, videoUrl: '/v/session1.mp4', createdAt: 0,
    clips: [
      { id: 'c1', gloss: 'hungry', english: 'hungry', startSec: 10, endSec: 12.5, verified: true, createdAt: 0 },
      { id: 'c2', gloss: 'dog', english: 'dog', startSec: 20, endSec: 22, verified: false, createdAt: 0 },
    ],
    ...over,
  }
}

describe('featured signer clips -> sign manifest', () => {
  it('maps tagged session clips to manifest entries with signer, license, verified', () => {
    const out = signerClipsToManifest([signer()], [session()], (sess) => sess.videoUrl ?? null)
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({
      gloss: 'HUNGRY', videoUrl: '/v/session1.mp4', signer: 'Maria', signerId: 's1',
      license: 'Bloom talent release v1 (signed 2026-12-01)', source: 'Featured signer session: Basic words',
      verified: true, startSec: 10, endSec: 12.5, kind: 'word',
    })
  })
  it('excludes signers without a signed release', () => {
    for (const status of ['not-sent', 'sent', 'withdrawn'] as const) {
      expect(signerClipsToManifest([signer({ release: { status } })], [session()], () => '/x.mp4')).toEqual([])
    }
  })
  it('plugs into the SignSource pipeline', async () => {
    setStore(new MemoryStore())
    await upsertSigner(signer({ published: true }))
    await upsertSession(session())
    const src = new CompositeSignSource([new FeaturedSignerSource(), new ManifestSignSource()])
    const plan = await planSigns('Are you hungry?', src)
    expect(plan.items.find((i) => i.type === 'clip')).toMatchObject({ clip: { gloss: 'HUNGRY', signer: 'Maria', startSec: 10 } })
    expect(plan.missing).toContain('YOU')
  })
})

describe('public snapshots', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('publish only published, released signers without pay data or hours', async () => {
    await upsertSigner({ ...signer({ published: true, identity: 'Deaf', shareIdentity: false }), hourlyRate: 150, bonusRule: { kind: 'per-verified-clip', amount: 5 } } as FeaturedSigner)
    await upsertSigner({ ...signer({ published: true, release: { status: 'sent' } }), id: 's2', name: 'Pending' })
    await upsertSession(session({ hours: 2 }))
    const pub = await listPublicSigners()
    expect(pub.map((x) => x.name)).toEqual(['Maria'])
    // Old records may still carry pay fields from the earlier paid plan; they must not reach the public snapshot.
    expect(pub[0]).toMatchObject({ identity: undefined })
    expect(pub[0]).not.toHaveProperty('hourlyRate')
    expect(pub[0]).not.toHaveProperty('bonusRule')
    expect((await listPublicSessions())[0].hours).toBe(0)
    await upsertSigner(signer({ published: true, release: { status: 'withdrawn' } }))
    expect(await listPublicSigners()).toEqual([])
    expect(await listPublicSessions()).toEqual([])
  })
})
