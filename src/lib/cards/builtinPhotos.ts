/**
 * Built-in card pictures shipped with the app (public/cards/). Unlike shared photos in Supabase, these load for everyone,
 * including signed-out kids. A grown-up's own picture and a published shared photo for the same word still win over them.
 *
 * DOG: Ricardo's fawn French bulldog puppy in her pink ruffled dress (Dec 21, 2026), turned into a cute 3D-animated cartoon sitting upright and facing forward, on a clean cream card in the
 * same printed-card layout as the produce cards (neon word on top, definition below). The front crop is done by frontPhotoInfo.
 */
export const BUILTIN_CARD_PHOTOS: Record<string, string> = {
  DOG: '/cards/dog-card.webp',
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')

/** The built-in picture for a card whose word is exactly this text ("DOG", "dog"). */
export function builtinPhotoUrl(text: string): string | undefined {
  return BUILTIN_CARD_PHOTOS[norm(text)]
}

/**
 * The built-in picture a phrase is about: the card with the same word, or else the built-in picture whose word appears in the
 * phrase ("I see a dog" -> DOG). "Hot dog" is food, not the animal, so it never picks the DOG picture.
 */
export function builtinPhotoInText(text: string): string | undefined {
  const exact = builtinPhotoUrl(text)
  if (exact) return exact
  const hay = ' ' + text.toUpperCase().replace(/[^A-Z]+/g, ' ').trim() + ' '
  const cleaned = hay.replace(/ HOT DOGS? /g, ' ')
  for (const [word, url] of Object.entries(BUILTIN_CARD_PHOTOS)) if (cleaned.includes(' ' + word + ' ')) return url
  return undefined
}

const blobs = new Map<string, Promise<Blob | null>>()
/** Download a built-in picture once per session. */
export function builtinPhotoBlob(url: string): Promise<Blob | null> {
  if (!blobs.has(url)) {
    blobs.set(url, (typeof fetch === 'function' ? fetch(url) : Promise.reject(new Error('no fetch')))
      .then((r) => (r.ok ? r.blob() : null))
      .catch(() => null))
  }
  return blobs.get(url)!
}
