import { describe, it, expect, beforeEach } from 'vitest'
import { moveDown, moveUp, reorder } from './order'
import { signerClipsToManifest } from './manifest'
import { payPeriod, ruleBonus, summarize, rateInRange } from './payouts'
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

describe('payouts (record keeping)', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('uses twice-monthly periods', () => {
    expect(payPeriod('2026-12-15')).toMatchObject({ key: '2026-12-A', start: '2026-12-01', end: '2026-12-15' })
    expect(payPeriod('2026-12-16')).toMatchObject({ key: '2026-12-B', start: '2026-12-16', end: '2026-12-31' })
    expect(payPeriod('2027-02-20').end).toBe('2027-02-28')
  })
  it('defaults rate to the $125-$150 range and checks it', () => {
    expect(newSigner('X').hourlyRate).toBe(125)
    expect(rateInRange(150)).toBe(true)
    expect(rateInRange(160)).toBe(false)
  })
  it('applies bonus rules', () => {
    expect(ruleBonus({ kind: 'per-verified-clip', amount: 5 }, 12, 0)).toBe(60)
    expect(ruleBonus({ kind: 'per-100-uses', amount: 10 }, 0, 250)).toBe(20)
    expect(ruleBonus({ kind: 'none' }, 9, 999)).toBe(0)
  })
  it('summarizes per signer per period', () => {
    const sg = signer({ hourlyRate: 140, bonusRule: { kind: 'per-verified-clip', amount: 5 } })
    const rows = summarize(
      [
        { id: '1', signerId: 's1', date: '2026-12-02', hours: 1, rate: 140 },
        { id: '2', signerId: 's1', date: '2026-12-09', hours: 1.5, rate: 140, bonus: 25 },
        { id: '3', signerId: 's1', date: '2026-12-20', hours: 2, rate: 150 },
      ],
      [sg],
      { s1: { '2026-12-A': { verifiedClips: 4, uses: 0 } } },
    )
    expect(rows).toEqual([
      expect.objectContaining({ period: '2026-12-B', hours: 2, base: 300, ruleBonus: 0, total: 300 }),
      expect.objectContaining({ period: '2026-12-A', hours: 2.5, base: 350, manualBonus: 25, ruleBonus: 20, total: 395 }),
    ])
  })
})

describe('public snapshots', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('publish only published, released signers without pay data or hours', async () => {
    await upsertSigner(signer({ published: true, hourlyRate: 150, bonusRule: { kind: 'per-verified-clip', amount: 5 }, identity: 'Deaf', shareIdentity: false }))
    await upsertSigner({ ...signer({ published: true, release: { status: 'sent' } }), id: 's2', name: 'Pending' })
    await upsertSession(session({ hours: 2 }))
    const pub = await listPublicSigners()
    expect(pub.map((x) => x.name)).toEqual(['Maria'])
    expect(pub[0]).toMatchObject({ hourlyRate: 0, bonusRule: { kind: 'none' }, identity: undefined })
    expect((await listPublicSessions())[0].hours).toBe(0)
    await upsertSigner(signer({ published: true, release: { status: 'withdrawn' } }))
    expect(await listPublicSigners()).toEqual([])
    expect(await listPublicSessions()).toEqual([])
  })
})
