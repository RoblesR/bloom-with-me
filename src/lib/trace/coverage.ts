export interface Pt { x: number; y: number }

/** Fraction of guide points that have a stroke point within `radius`. */
export function coverage(guide: Pt[], strokes: Pt[], radius: number): number {
  if (!guide.length) return 0
  const r2 = radius * radius
  let hit = 0
  for (const g of guide) if (strokes.some((s) => (s.x - g.x) ** 2 + (s.y - g.y) ** 2 <= r2)) hit++
  return hit / guide.length
}

/** Fraction of stroke points that land near the letter (stops "scribble everywhere" from counting). */
export function precision(guide: Pt[], strokes: Pt[], radius: number): number {
  if (!strokes.length) return 0
  const r2 = radius * radius
  let near = 0
  for (const s of strokes) if (guide.some((g) => (s.x - g.x) ** 2 + (s.y - g.y) ** 2 <= r2)) near++
  return near / strokes.length
}

export interface TraceRules { radius: number; minCoverage: number; minPrecision: number }
/** Forgiving defaults for kids still building fine-motor control. */
export const KID_RULES: TraceRules = { radius: 22, minCoverage: 0.6, minPrecision: 0.45 }

export function isTraced(guide: Pt[], strokes: Pt[], rules: TraceRules = KID_RULES): boolean {
  return coverage(guide, strokes, rules.radius) >= rules.minCoverage && precision(guide, strokes, rules.radius * 1.6) >= rules.minPrecision
}

export function praiseFor(word: string): string {
  return `You just spelled ${word.toLowerCase()}, great job!`
}

/** Samples the filled pixels of a letter drawn on a canvas into guide points. Browser only. */
export function sampleLetter(letter: string, size: number, step = 10): Pt[] {
  const c = document.createElement('canvas')
  c.width = size; c.height = size
  const ctx = c.getContext('2d')
  if (!ctx) return []
  ctx.font = `700 ${Math.round(size * 0.78)}px Fredoka, Nunito, system-ui, sans-serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(letter, size / 2, size / 2 + size * 0.04)
  const data = ctx.getImageData(0, 0, size, size).data
  const pts: Pt[] = []
  for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += step) if (data[(y * size + x) * 4 + 3] > 128) pts.push({ x, y })
  return pts
}
