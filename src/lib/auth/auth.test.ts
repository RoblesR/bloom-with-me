import { describe, it, expect, beforeEach } from 'vitest'
import { LocalMagicLinkAuth } from './auth'
import { addChild, greeting, listChildren, removeChild } from '../profile/children'
import { MemoryStore, setStore } from '../storage/store'

beforeEach(() => setStore(new MemoryStore()))

describe('greeting', () => {
  const at = (h: number) => new Date(2026, 10, 30, h, 15)
  it('greets by time of day', () => {
    expect(greeting('Jayden', at(8))).toBe('Good morning, Jayden')
    expect(greeting('Eva', at(13))).toBe('Good afternoon, Eva')
    expect(greeting('Eva', at(19))).toBe('Good evening, Eva')
    expect(greeting('Eva', at(2))).toBe('Good evening, Eva')
    expect(greeting('Jayden', at(5))).toBe('Good morning, Jayden')
    expect(greeting('Jayden', at(12))).toBe('Good afternoon, Jayden')
    expect(greeting('Jayden', at(17))).toBe('Good evening, Jayden')
  })
})

describe('local magic link auth (stub)', () => {
  it('signs in with a one-time link and keeps one account per email', async () => {
    const a = new LocalMagicLinkAuth()
    const req = await a.requestMagicLink(' Ricardo@Example.com ')
    expect(req.devLink).toContain(req.token)
    const p = await a.verify(req.token)
    expect(p.email).toBe('ricardo@example.com')
    expect((await a.current())?.id).toBe(p.id)
    await expect(a.verify(req.token)).rejects.toThrow()
    const again = await a.verify((await a.requestMagicLink('ricardo@example.com')).token)
    expect(again.id).toBe(p.id)
    await a.signOut()
    expect(await a.current()).toBeNull()
  })

  it('stores a typed display name and will not replace it with a blank one', async () => {
    const a = new LocalMagicLinkAuth()
    const first = await a.verify((await a.requestMagicLink('ana@x.com', '  Ana  ')).token)
    expect(first.displayName).toBe('Ana')
    const again = await a.verify((await a.requestMagicLink('ana@x.com', '   ')).token)
    expect(again.id).toBe(first.id)
    expect(again.displayName).toBe('Ana')
  })
  it('rejects bad emails', async () => {
    await expect(new LocalMagicLinkAuth().requestMagicLink('nope')).rejects.toThrow()
  })
  it('stores multiple child profiles per parent', async () => {
    await addChild('p1', { name: 'Jayden', sex: 'boy' })
    const eva = await addChild('p1', { name: 'Eva', sex: 'girl' })
    expect((await listChildren('p1')).map((c) => c.name)).toEqual(['Jayden', 'Eva'])
    await removeChild('p1', eva.id)
    expect((await listChildren('p1')).map((c) => c.name)).toEqual(['Jayden'])
  })
})
