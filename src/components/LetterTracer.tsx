import { useEffect, useMemo, useRef, useState } from 'react'
import { initialState, letterProgress, makeLetter, step, strokeGuide, TOLERANCE, type TraceState } from '../lib/trace/tracer'
import { LETTER_LINES } from '../lib/trace/letters'
import type { Pt } from '../lib/trace/geometry'
import { loadSettings } from '../lib/settings'
import { useInkPointer } from '../lib/ui/useInkPointer'

const PX = 360
const SCALE = PX / 100
const C = { leaf: '#D7E4CB', sage: '#6E8F62', forest: '#1E4A32', coral: '#B84332', gold: '#C8922A', white: '#FFFDF8' }

/**
 * Tracing constrained to the letter. Ink appears only inside the letter's corridor (the canvas
 * is masked to it), off-path drawing is ignored, and progress follows stroke order and direction
 * from numbered start dots with arrows.
 */
export function LetterTracer({ char, onComplete }: { char: string; onComplete: () => void }) {
  const settings = useMemo(loadSettings, [])
  const tol = TOLERANCE[settings.traceTolerance]
  const letter = useMemo(() => makeLetter(char), [char])
  const canvas = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement | null>(null)
  const mask = useRef<HTMLCanvasElement | null>(null)
  const state = useRef<TraceState>(initialState())
  const lastInk = useRef<Pt | null>(null)
  const [pct, setPct] = useState(0)
  const [strokeNo, setStrokeNo] = useState(1)
  const completed = useRef(false)

  const strokePath = (ctx: CanvasRenderingContext2D, pts: Pt[]) => {
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x * SCALE, p.y * SCALE) : ctx.moveTo(p.x * SCALE, p.y * SCALE)))
  }

  // Build the corridor mask and a fresh ink layer whenever the letter changes.
  useEffect(() => {
    if (!letter) return
    state.current = initialState(); completed.current = false; setPct(0); setStrokeNo(1)
    const make = () => { const c = document.createElement('canvas'); c.width = PX; c.height = PX; return c }
    ink.current = make()
    mask.current = make()
    const m = mask.current.getContext('2d')!
    m.strokeStyle = '#000'; m.lineWidth = tol * 2 * SCALE; m.lineCap = 'round'; m.lineJoin = 'round'
    letter.paths.forEach((p) => { strokePath(m, p.pts); m.stroke() })
    render()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letter, tol])

  function render() {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !letter) return
    const st = state.current
    ctx.clearRect(0, 0, PX, PX)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    // Kindergarten handwriting paper (cosmetic). Lines sit on existing letter metrics.
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, PX, PX)
    const yCap = LETTER_LINES.cap * SCALE
    const yMid = LETTER_LINES.xHeight * SCALE
    const yBase = LETTER_LINES.baseline * SCALE
    ctx.strokeStyle = '#C4473A'
    ctx.lineWidth = 2.5
    ctx.setLineDash([])
    ctx.beginPath(); ctx.moveTo(0, yCap); ctx.lineTo(PX, yCap); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, yBase); ctx.lineTo(PX, yBase); ctx.stroke()
    ctx.strokeStyle = '#8AA0B4'
    ctx.lineWidth = 2
    ctx.setLineDash([7, 7])
    ctx.beginPath(); ctx.moveTo(0, yMid); ctx.lineTo(PX, yMid); ctx.stroke()
    ctx.setLineDash([])
    // corridor
    ctx.strokeStyle = C.leaf; ctx.lineWidth = tol * 2 * SCALE
    letter.paths.forEach((p) => { strokePath(ctx, p.pts); ctx.stroke() })
    // centerlines: done = solid sage, current = dashed forest, later = dashed sage
    letter.paths.forEach((p, i) => {
      ctx.setLineDash(i < st.stroke || st.done ? [] : [6, 8])
      ctx.strokeStyle = i === st.stroke && !st.done ? C.forest : C.sage
      ctx.lineWidth = 3
      strokePath(ctx, p.pts); ctx.stroke()
    })
    ctx.setLineDash([])
    // ink, masked to the corridor
    if (ink.current && mask.current) {
      const tmp = document.createElement('canvas'); tmp.width = PX; tmp.height = PX
      const t = tmp.getContext('2d')!
      t.drawImage(ink.current, 0, 0)
      t.globalCompositeOperation = 'destination-in'
      t.drawImage(mask.current, 0, 0)
      ctx.drawImage(tmp, 0, 0)
    }
    // progress along the correct path
    ctx.strokeStyle = C.coral; ctx.lineWidth = Math.max(10, tol * 1.1 * SCALE)
    letter.paths.forEach((p, i) => {
      if (i < st.stroke || st.done) { strokePath(ctx, p.pts); ctx.stroke() }
      else if (i === st.stroke && st.progress > 0) {
        const upto = p.pts.filter((_, k) => p.cum[k] <= st.progress)
        if (upto.length > 1) { strokePath(ctx, upto); ctx.stroke() }
      }
    })
    // numbered start dots + arrow for the current stroke (drawn last-to-first so the current dot is on top)
    letter.paths.map((p, i) => [p, i] as const).reverse().forEach(([p, i]) => {
      if (st.done || i < st.stroke) return
      const g = strokeGuide(p)
      const x = g.start.x * SCALE, y = g.start.y * SCALE
      const current = i === st.stroke
      ctx.fillStyle = current ? C.gold : C.white
      ctx.strokeStyle = C.forest; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(x, y, current ? 16 : 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = C.forest; ctx.font = `800 ${current ? 16 : 13}px Nunito, system-ui, sans-serif`
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), x, y + 1)
      if (current && st.progress === 0) {
        const ax = x + g.dir.x * 34, ay = y + g.dir.y * 34
        ctx.strokeStyle = C.forest; ctx.lineWidth = 4
        ctx.beginPath(); ctx.moveTo(x + g.dir.x * 20, y + g.dir.y * 20); ctx.lineTo(ax, ay); ctx.stroke()
        const nx = -g.dir.y, ny = g.dir.x
        ctx.beginPath(); ctx.moveTo(ax, ay)
        ctx.lineTo(ax - g.dir.x * 10 + nx * 7, ay - g.dir.y * 10 + ny * 7)
        ctx.lineTo(ax - g.dir.x * 10 - nx * 7, ay - g.dir.y * 10 - ny * 7)
        ctx.closePath(); ctx.fillStyle = C.forest; ctx.fill()
      }
    })
  }

  const toLetter = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }

  const feed = (p: Pt) => {
    if (!letter || completed.current) return
    const res = step(letter, state.current, p, { tolerance: tol, snap: settings.traceSnap })
    state.current = res.state
    const ictx = ink.current?.getContext('2d')
    if (res.ink && ictx) {
      ictx.strokeStyle = C.coral; ictx.fillStyle = C.coral; ictx.lineCap = 'round'; ictx.lineWidth = 14
      const prev = lastInk.current
      if (prev) { ictx.beginPath(); ictx.moveTo(prev.x * SCALE, prev.y * SCALE); ictx.lineTo(res.ink.x * SCALE, res.ink.y * SCALE); ictx.stroke() }
      else { ictx.beginPath(); ictx.arc(res.ink.x * SCALE, res.ink.y * SCALE, 7, 0, Math.PI * 2); ictx.fill() }
      lastInk.current = res.ink
    } else {
      lastInk.current = null // off the letter: ignored, and the next ink starts fresh
    }
    if (res.advanced) { setPct(Math.round(letterProgress(letter, res.state) * 100)); setStrokeNo(res.state.stroke + 1) }
    render()
    if (res.state.done && !completed.current) { completed.current = true; onComplete() }
  }

  const pointer = useInkPointer({
    onStart: (e) => { lastInk.current = null; feed(toLetter(e)) },
    onMove: (e) => feed(toLetter(e)),
    onEnd: () => { lastInk.current = null },
  })

  if (!letter) return <p className="notice">No tracing path for “{char}” yet.</p>
  const strokes = letter.paths.length
  return (
    <div className="letter-tracer">
      <canvas
        ref={canvas}
        width={PX}
        height={PX}
        className="trace-canvas handwriting-paper"
        role="img"
        aria-label={`Trace the letter ${char}. Start at the gold dot number ${strokeNo} and follow the arrow. Stroke ${Math.min(strokeNo, strokes)} of ${strokes}.`}
        {...pointer}
      />
      <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Letter ${char} progress`}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
