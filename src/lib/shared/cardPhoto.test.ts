import { describe, expect, it } from 'vitest'
import { CARD_PHOTO_CROP, looksLikePrintedCard } from './cardPhoto'

const CREAM = [247, 241, 230]
/** A synthetic picture: cream background, a coloured photo block on top, dark "definition" lines below (like the printed produce cards). */
function printed(w = 420, h = 720, opts: { text?: boolean; photoOnly?: boolean } = {}) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    let c = CREAM
    const inPhoto = x >= w * 0.0714 && x < w * 0.9286 && y >= h * 0.0417 && y < h * 0.7083
    if (inPhoto || opts.photoOnly) c = [200, 60 + ((x * 7 + y * 3) % 120), 40]
    if (opts.text !== false && !opts.photoOnly && y > h * 0.755 && y < h * 0.9 && x > w * 0.2 && x < w * 0.8 && (Math.floor(y / 6) % 3 === 0)) c = [30, 75, 50]
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255
  }
  return { data, width: w, height: h }
}

describe('printed card pictures (photo + definition printed on it)', () => {
  it('recognises a tall card picture with cream margins and definition text below the photo', () => {
    expect(looksLikePrintedCard(printed())).toBe(true)
  })
  it('leaves a plain photo alone (landscape, or tall but full-bleed)', () => {
    expect(looksLikePrintedCard(printed(640, 480))).toBe(false)
    expect(looksLikePrintedCard(printed(420, 720, { photoOnly: true }))).toBe(false)
  })
  it('leaves a tall cream-framed picture with no definition text alone', () => {
    expect(looksLikePrintedCard(printed(420, 720, { text: false }))).toBe(false)
  })
  it('the crop keeps the photo part only: it ends above where the definition starts (definition begins near 75% of the height)', () => {
    expect(CARD_PHOTO_CROP.y1).toBeLessThan(0.75)
    expect(CARD_PHOTO_CROP.y0).toBeGreaterThan(0)
    expect(CARD_PHOTO_CROP.x0).toBeGreaterThan(0)
    expect(CARD_PHOTO_CROP.x1).toBeLessThan(1)
  })
})

describe('crop keeps the whole neon word', () => {
  it('starts at the top edge of the photo area (the neon word sits inside the photo, just under its top edge) and ends above the definition', () => {
    expect(CARD_PHOTO_CROP.y0).toBeLessThanOrEqual(60 / 1440)
    expect(CARD_PHOTO_CROP.y1).toBeLessThan(0.75)
  })
})
