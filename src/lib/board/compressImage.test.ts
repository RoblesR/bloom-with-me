import { describe, expect, it } from 'vitest'
import { MAX_BYTES, MAX_DIM, compressImage, fitWithin, type Codec } from './compressImage'

const blob = (n: number, type = 'image/webp') => new Blob([new Uint8Array(n)], { type })

describe('fitWithin', () => {
  it('shrinks the long side to 1024 and keeps the shape; never enlarges', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: MAX_DIM, height: 768 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 768, height: MAX_DIM })
    expect(fitWithin(600, 400)).toEqual({ width: 600, height: 400 })
  })
})

describe('compressImage', () => {
  it('resizes then lowers quality until it is under 1 MB', async () => {
    const calls: Array<[number, number, number]> = []
    const codec: Codec = {
      decode: async () => ({ width: 4000, height: 3000 }),
      encode: async (s, q) => { calls.push([s.width, s.height, q]); return blob(q > 0.7 ? 1_500_000 : 400_000) },
    }
    const out = await compressImage(blob(9_000_000, 'image/jpeg'), codec)
    expect(out.size).toBeLessThanOrEqual(MAX_BYTES)
    expect(calls[0].slice(0, 2)).toEqual([1024, 768])
    expect(calls.length).toBe(3)
  })
  it('shrinks the dimensions again when quality alone is not enough', async () => {
    const codec: Codec = { decode: async () => ({ width: 2000, height: 2000 }), encode: async (s) => blob(s.width > 600 ? 2_000_000 : 300_000) }
    const out = await compressImage(blob(5_000_000, 'image/png'), codec)
    expect(out.size).toBeLessThan(MAX_BYTES)
  })
  it('rejects files that are not pictures', async () => {
    await expect(compressImage(new Blob(['x'], { type: 'text/plain' }), null)).rejects.toThrow(/picture/i)
  })
  it('without a codec keeps a small picture and refuses a huge one', async () => {
    const small = blob(10_000, 'image/jpeg')
    expect(await compressImage(small, null)).toBe(small)
    await expect(compressImage(blob(MAX_BYTES + 1, 'image/jpeg'), null)).rejects.toThrow(/too big/i)
  })
})
