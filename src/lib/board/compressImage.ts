/** Phrase pictures are shrunk on the device before they are saved or uploaded: max ~1024px, WebP/JPEG, under ~1 MB. */
export const MAX_DIM = 1024
export const MAX_BYTES = 1_000_000

export function fitWithin(w: number, h: number, max = MAX_DIM): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h, 1))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

export interface Codec {
  decode(file: Blob): Promise<{ width: number; height: number }>
  /** Encode at the given size and quality, as WebP when the browser can, else JPEG. */
  encode(size: { width: number; height: number }, quality: number): Promise<Blob>
}

/** Canvas codec for real browsers. */
function browserCodec(): Codec | null {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null
  let bmp: ImageBitmap | null = null
  return {
    async decode(file) { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions); return { width: bmp.width, height: bmp.height } },
    async encode({ width, height }, quality) {
      const c = document.createElement('canvas'); c.width = width; c.height = height
      const ctx = c.getContext('2d'); if (!ctx || !bmp) throw new Error('no canvas')
      ctx.drawImage(bmp, 0, 0, width, height)
      const to = (type: string) => new Promise<Blob | null>((res) => c.toBlob(res, type, quality))
      const webp = await to('image/webp')
      if (webp && webp.type === 'image/webp') return webp
      const jpg = await to('image/jpeg')
      if (!jpg) throw new Error('encode failed')
      return jpg
    },
  }
}

export class ImageError extends Error {}

export async function compressImage(file: Blob, codec: Codec | null = browserCodec()): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new ImageError('Please choose a picture file.')
  if (!codec) { // no way to resize here: only keep it if it is already small
    if (file.size <= MAX_BYTES) return file
    throw new ImageError('That picture is too big to shrink on this device. Try a smaller one.')
  }
  const src = await codec.decode(file)
  let size = fitWithin(src.width, src.height)
  for (let round = 0; round < 4; round++) {
    for (const q of [0.85, 0.72, 0.6, 0.5]) {
      const out = await codec.encode(size, q)
      if (out.size <= MAX_BYTES) return out
    }
    size = fitWithin(size.width * 0.75, size.height * 0.75, MAX_DIM)
  }
  throw new ImageError('Could not make that picture small enough. Try another one.')
}
