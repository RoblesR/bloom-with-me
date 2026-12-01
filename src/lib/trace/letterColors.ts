/** Bright letter fills for the word card. Tuned for large type on cream (#F4EFE4). */
const FILL: Record<string, string> = {
  A: '#C23020',
  B: '#1F6AA8',
  C: '#B8860B',
  D: '#1E6B4A',
  E: '#2E7A3E',
  F: '#C23020',
  G: '#C4610A',
  H: '#1F6AA8',
  I: '#7A3E8C',
  J: '#2E7A3E',
  K: '#C4610A',
  L: '#B8860B',
  M: '#1F6AA8',
  N: '#C23020',
  O: '#1E6B4A',
  P: '#1F6AA8',
  Q: '#7A3E8C',
  R: '#C23020',
  S: '#C4610A',
  T: '#1F6AA8',
  U: '#2E7A3E',
  V: '#7A3E8C',
  W: '#1F6AA8',
  X: '#C23020',
  Y: '#2E7A3E',
  Z: '#B8860B',
}

/** Upcoming (not-yet-traced) letters on the word card. */
export const LETTER_PENDING = '#8B8680'

/**
 * Color for a letter in a word. Repeated letters can shift slightly so two P's in APPLE
 * read as blue then a blue-red, matching the fruit-card palette.
 */
export function letterColor(ch: string, index = 0, word = ''): string {
  const u = ch.toUpperCase()
  const base = FILL[u] ?? '#1E4A32'
  if (!word) return base
  const raw = word.toUpperCase()
  if (u === 'P' && raw[index] === 'P' && raw.indexOf('P') !== index) return '#9A2E5A'
  return base
}
