/**
 * Some shared-card photos in the library are whole printed card pictures: a tall (about 7:12) picture with the photo and a
 * neon word at the top, and the DEFINITION printed underneath on a cream band. Shown as the card FRONT that puts the
 * definition on the front. This finds such pictures by their look (tall, cream margins on the left, right and top, a cream
 * band between the photo and the definition, and dark definition text lower down) and cuts out just the photo part, so the
 * front shows the photo and the app's own word. The stored files are not changed; the back of the card is not touched.
 *
 * Layout of those pictures (fractions of width / height): photo from x 60/840 to 780/840 and y 60/1440 to 1020/1440.
 */
export const CARD_PHOTO_CROP = { x0: 60 / 840, x1: 780 / 840, y0: 60 / 1440, y1: 1020 / 1440 } as const
const CARD_RATIO = 840 / 1440

type Px = { data: Uint8ClampedArray | number[]; width: number; height: number }

/** Fraction of pixels in a rectangle (fractions of the image) that are the cream card background. */
function creamFraction(px: Px, x0: number, y0: number, x1: number, y1: number): number {
  const { width: W, height: H, data } = px
  let n = 0, hit = 0
  const xa = Math.floor(x0 * W), xb = Math.ceil(x1 * W), ya = Math.floor(y0 * H), yb = Math.ceil(y1 * H)
  for (let y = ya; y < yb; y += 2) for (let x = xa; x < xb; x += 2) {
    const i = (y * W + x) * 4
    n++
    if (Math.abs(data[i] - 247) + Math.abs(data[i + 1] - 241) + Math.abs(data[i + 2] - 230) < 36) hit++
  }
  return n ? hit / n : 0
}
/** Fraction of pixels that are dark (definition text). */
function darkFraction(px: Px, x0: number, y0: number, x1: number, y1: number): number {
  const { width: W, height: H, data } = px
  let n = 0, hit = 0
  for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y += 2) for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x += 2) {
    const i = (y * W + x) * 4
    n++
    if (data[i] + data[i + 1] + data[i + 2] < 330) hit++
  }
  return n ? hit / n : 0
}

/** Fraction of pixels in a rectangle that are the gold card border. */
function goldFraction(px: Px, x0: number, y0: number, x1: number, y1: number): number {
  const { width: W, height: H, data } = px
  let n = 0, hit = 0
  for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y += 2) for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x += 2) {
    const i = (y * W + x) * 4
    const r = data[i], g = data[i + 1], b = data[i + 2]
    n++
    if (r > 170 && r < 235 && g > 110 && g < 190 && b < 110 && r - b > 80) hit++
  }
  return n ? hit / n : 0
}

/**
 * True when the picture is one of the square (1024x1024) printed flashcards: cream outer border, gold frame, cream inner
 * margin, and the neon word on the picture. These carry no definition on the front, so they are shown whole (not cut).
 */
export function looksLikeSquarePrintedCard(px: Px): boolean {
  const ratio = px.width / px.height
  if (Math.abs(ratio - 1) > 0.03) return false
  const goldLeft = goldFraction(px, 8 / 1024, 200 / 1024, 21 / 1024, 800 / 1024)
  const goldTop = goldFraction(px, 200 / 1024, 8 / 1024, 800 / 1024, 21 / 1024)
  const creamLeft = creamFraction(px, 30 / 1024, 200 / 1024, 52 / 1024, 800 / 1024)
  const creamTop = creamFraction(px, 200 / 1024, 28 / 1024, 800 / 1024, 52 / 1024)
  return goldLeft > 0.8 && goldTop > 0.8 && creamLeft > 0.8 && creamTop > 0.8
}

/** True when the pixels look like one of the printed card pictures (photo on top, definition printed below). */
export function looksLikePrintedCard(px: Px): boolean {
  const ratio = px.width / px.height
  if (Math.abs(ratio - CARD_RATIO) > 0.035) return false
  const left = creamFraction(px, 26 / 840, 60 / 1440, 56 / 840, 1020 / 1440)
  const right = creamFraction(px, 784 / 840, 60 / 1440, 814 / 840, 1020 / 1440)
  const top = creamFraction(px, 60 / 840, 26 / 1440, 780 / 840, 56 / 1440)
  const band = creamFraction(px, 60 / 840, 1026 / 1440, 780 / 840, 1080 / 1440)
  const text = darkFraction(px, 60 / 840, 1085 / 1440, 780 / 840, 1300 / 1440)
  return left > 0.85 && right > 0.85 && top > 0.85 && band > 0.85 && text > 0.02
}

const cache = new WeakMap<Blob, Promise<FrontPhoto>>()

export interface FrontPhoto {
  blob: Blob
  /** True when the picture was a printed card picture (it carries its own neon word), so the app's own word text on the front is not needed. */
  printed: boolean
}

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await Promise.race([createImageBitmap(blob), new Promise<null>((res) => setTimeout(() => res(null), 8000))])
      if (bmp) return bmp
    }
  } catch { /* fall through */ }
  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') return null
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    setTimeout(() => { URL.revokeObjectURL(url); resolve(null) }, 8000) // never hang the card on a picture that won't load
    img.src = url
  })
}

async function cut(blob: Blob): Promise<FrontPhoto> {
  const plain: FrontPhoto = { blob, printed: false }
  if (typeof document === 'undefined') return plain
  const img = await decode(blob)
  if (!img) return plain
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width
  const h = 'naturalHeight' in img ? img.naturalHeight : img.height
  if (!w || !h) return plain
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings)
  if (!ctx) return plain
  ctx.drawImage(img, 0, 0)
  let px: ImageData
  try { px = ctx.getImageData(0, 0, w, h) } catch { return plain }
  if (looksLikeSquarePrintedCard(px)) return { blob, printed: true }
  if (!looksLikePrintedCard(px)) return plain
  const { x0, x1, y0, y1 } = CARD_PHOTO_CROP
  const sx = Math.round(x0 * w), sy = Math.round(y0 * h), sw = Math.round((x1 - x0) * w), sh = Math.round((y1 - y0) * h)
  const out = document.createElement('canvas')
  out.width = sw; out.height = sh
  const o = out.getContext('2d')
  if (!o) return plain
  o.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh)
  const type = blob.type === 'image/png' ? 'image/png' : 'image/webp'
  const made = await new Promise<Blob | null>((res) => out.toBlob(res, type, 0.9))
  return made ? { blob: made, printed: true } : plain
}

/** The photo to show on a card front: a printed card picture is cut down to its photo; any other picture is returned as is. Also says whether it was a printed card picture. */
export function frontPhotoInfo(blob: Blob): Promise<FrontPhoto> {
  let p = cache.get(blob)
  if (!p) { p = cut(blob).catch((): FrontPhoto => ({ blob, printed: false })); cache.set(blob, p) }
  return p
}
export async function frontPhoto(blob: Blob): Promise<Blob> { return (await frontPhotoInfo(blob)).blob }
