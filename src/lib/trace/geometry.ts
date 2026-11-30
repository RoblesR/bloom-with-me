export interface Pt { x: number; y: number }

/** A stroke resampled to evenly spaced points with cumulative arc length. */
export interface Path { pts: Pt[]; cum: number[]; length: number }

export function toPath(points: Pt[], step = 1.5): Path {
  const pts: Pt[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    const n = Math.max(1, Math.ceil(d / step))
    for (let k = 1; k <= n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
  }
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  return { pts, cum, length: cum[cum.length - 1] }
}

export interface Projection { dist: number; s: number; point: Pt }

/** Nearest point on the path, optionally only within arc-length window [sMin, sMax]. */
export function project(p: Pt, path: Path, sMin = -Infinity, sMax = Infinity): Projection | null {
  let best: Projection | null = null
  for (let i = 1; i < path.pts.length; i++) {
    if (path.cum[i] < sMin || path.cum[i - 1] > sMax) continue
    const a = path.pts[i - 1], b = path.pts[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const len2 = dx * dx + dy * dy || 1e-9
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
    t = Math.max(0, Math.min(1, t))
    const q = { x: a.x + dx * t, y: a.y + dy * t }
    const s = path.cum[i - 1] + t * (path.cum[i] - path.cum[i - 1])
    if (s < sMin || s > sMax) continue
    const dist = Math.hypot(p.x - q.x, p.y - q.y)
    if (!best || dist < best.dist) best = { dist, s, point: q }
  }
  return best
}

/** Point at arc length s along the path. */
export function pointAt(path: Path, s: number): Pt {
  if (s <= 0) return path.pts[0]
  if (s >= path.length) return path.pts[path.pts.length - 1]
  let i = 1
  while (path.cum[i] < s) i++
  const t = (s - path.cum[i - 1]) / (path.cum[i] - path.cum[i - 1] || 1)
  const a = path.pts[i - 1], b = path.pts[i]
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
