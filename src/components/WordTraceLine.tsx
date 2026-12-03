import { useEffect, useMemo, useRef, useState } from 'react'
import { initialState, letterProgress, makeLetter, step, strokeGuide, TOLERANCE, type Letter, type TraceState } from '../lib/trace/tracer'
import { LETTER_LINES } from '../lib/trace/letters'
import { capSlackUnits, effectiveTolerance, letterLayout, letterSlot, pointerToLetter, FIT_FLOOR_PX } from '../lib/trace/wordLayout'
import type { Pt } from '../lib/trace/geometry'
import { loadSettings } from '../lib/settings'
import { useInkPointer } from '../lib/ui/useInkPointer'
import { letterColor, LETTER_PENDING } from '../lib/trace/letterColors'

const C = { leaf: '#D7E4CB', sage: '#6E8F62', forest: '#1E4A32', gold: '#C8922A', white: '#FFFDF8', paperRed: '#C4473A', mid: '#8AA0B4' }

/**
 * One long kindergarten handwriting line holding the WHOLE word at once.
 * There are no per-letter boxes. Ruled lines (thick red cap and baseline, dashed
 * midline) run the full width. Each letter still uses the existing 100×100
 * corridor and stroke-order logic; pointer coordinates are mapped into the
 * current letter only. Extra paper above the cap line, plus a small hit slack,
 * lets a finger land on the top of letters like E. On a narrow screen a long
 * word stays on this one line and the paper scrolls sideways (see wordLayout.ts).
 */
export function WordTraceLine({ word, letters, index, onComplete, resetSignal = 0 }: {
  word: string
  letters: string[]
  index: number
  onComplete: () => void
  /** Bump to clear ONLY the current letter's attempt (the "Try this letter again" button). Finished letters stay. */
  resetSignal?: number
}) {
  const settings = useMemo(loadSettings, [])
  const baseTol = TOLERANCE[settings.traceTolerance]
  const wrap = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement | null>(null)
  const mask = useRef<HTMLCanvasElement | null>(null)
  const state = useRef<TraceState>(initialState())
  const lastInk = useRef<Pt | null>(null)
  const completed = useRef(false)
  const [avail, setAvail] = useState({ w: 360, h: 160, fit: false })
  const [pct, setPct] = useState(0)
  const [strokeNo, setStrokeNo] = useState(1)

  const made = useMemo(() => letters.map((ch) => makeLetter(ch)), [letters.join('')]) // eslint-disable-line react-hooks/exhaustive-deps
  const layout = useMemo(() => letterLayout(letters.length, avail.w, avail.h, { fit: avail.fit }), [letters.length, avail])
  // Corridor half-width: the chosen tolerance, but never narrower than a fingertip on small (long-word) letters.
  const tol = effectiveTolerance(baseTol, layout.size)
  const capSlack = capSlackUnits(layout.size)
  const current = made[index] ?? null
  const scale = layout.size / 100

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const apply = () => {
      const bar = el.querySelector('.progress-bar') as HTMLElement | null
      const barH = bar?.offsetHeight ?? 0
      // Landscape: the whole word must fit the visible area (touch cannot scroll the paper).
      const landscape = window.matchMedia ? window.matchMedia('(orientation: landscape)').matches : window.innerWidth > window.innerHeight
      setAvail({
        w: Math.max(FIT_FLOOR_PX, Math.floor(el.clientWidth)),
        h: Math.max(FIT_FLOOR_PX, Math.floor(el.clientHeight - barH - 6)),
        fit: landscape,
      })
    }
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Fresh ink + corridor mask whenever the current letter (or size) changes.
  useEffect(() => {
    if (!current) return
    state.current = initialState(); completed.current = false; setPct(0); setStrokeNo(1)
    const px = Math.max(1, Math.round(layout.size))
    const make = () => { const c = document.createElement('canvas'); c.width = px; c.height = px; return c }
    ink.current = make()
    mask.current = make()
    const m = mask.current.getContext('2d')!
    m.strokeStyle = '#000'; m.lineWidth = tol * 2 * scale; m.lineCap = 'round'; m.lineJoin = 'round'
    current.paths.forEach((p) => { strokePath(m, p.pts, scale); m.stroke() })
    lastInk.current = null
    render()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, layout.size, tol, index])

  // "Try this letter again": wipe the current letter's ink and progress. Letters before it stay done.
  useEffect(() => {
    if (!resetSignal || !current) return
    state.current = initialState(); completed.current = false; setPct(0); setStrokeNo(1)
    const c = ink.current
    if (c) c.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    lastInk.current = null
    render()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal])

  function strokePath(ctx: CanvasRenderingContext2D, pts: Pt[], sc: number) {
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x * sc, p.y * sc) : ctx.moveTo(p.x * sc, p.y * sc)))
  }

  function withLetter(ctx: CanvasRenderingContext2D, i: number, fn: () => void) {
    const slot = letterSlot(i, layout)
    ctx.save()
    ctx.translate(slot.x, layout.padY)
    fn()
    ctx.restore()
  }

  function render() {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const w = Math.max(layout.width, avail.w)
    const h = layout.height
    if (canvas.current!.width !== Math.round(w) || canvas.current!.height !== Math.round(h)) {
      canvas.current!.width = Math.round(w)
      canvas.current!.height = Math.round(h)
    }
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = C.white
    ctx.fillRect(0, 0, w, h)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    const y0 = layout.padY
    const yCap = y0 + LETTER_LINES.cap * scale
    const yMid = y0 + LETTER_LINES.xHeight * scale
    const yBase = y0 + LETTER_LINES.baseline * scale
    // One continuous ruled line, thick top and baseline.
    ctx.strokeStyle = C.paperRed
    ctx.lineWidth = Math.max(3, scale * 2.4)
    ctx.setLineDash([])
    ctx.beginPath(); ctx.moveTo(0, yCap); ctx.lineTo(w, yCap); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, yBase); ctx.lineTo(w, yBase); ctx.stroke()
    ctx.strokeStyle = C.mid
    ctx.lineWidth = Math.max(1.5, scale * 1.4)
    ctx.setLineDash([8, 8])
    ctx.beginPath(); ctx.moveTo(0, yMid); ctx.lineTo(w, yMid); ctx.stroke()
    ctx.setLineDash([])

    letters.forEach((_, i) => {
      const letter = made[i]
      if (!letter) return
      withLetter(ctx, i, () => drawLetter(ctx, letter, i))
    })
  }

  function drawLetter(ctx: CanvasRenderingContext2D, letter: Letter, i: number) {
    const done = i < index
    const on = i === index
    const color = done || on ? letterColor(letters[i], i, word) : LETTER_PENDING
    const st = on ? state.current : (done ? { stroke: letter.paths.length, progress: 0, done: true } as TraceState : initialState())

    if (on) {
      ctx.strokeStyle = C.leaf
      ctx.lineWidth = tol * 2 * scale
      letter.paths.forEach((p) => { strokePath(ctx, p.pts, scale); ctx.stroke() })
    }
    letter.paths.forEach((p, pi) => {
      const active = on && pi === st.stroke && !st.done
      ctx.setLineDash(done || (on && (pi < st.stroke || st.done)) ? [] : [6, 8])
      ctx.strokeStyle = done ? color : active ? C.forest : LETTER_PENDING
      ctx.lineWidth = done ? Math.max(6, scale * 5) : Math.max(2.5, scale * 2)
      strokePath(ctx, p.pts, scale); ctx.stroke()
    })
    ctx.setLineDash([])

    if (on && ink.current && mask.current) {
      const tmp = document.createElement('canvas')
      tmp.width = ink.current.width
      tmp.height = ink.current.height
      const t = tmp.getContext('2d')!
      t.drawImage(ink.current, 0, 0)
      t.globalCompositeOperation = 'destination-in'
      t.drawImage(mask.current, 0, 0)
      ctx.drawImage(tmp, 0, 0)
    }
    if (on) drawGuides(ctx, letter, st, scale, color)
  }

  function drawGuides(ctx: CanvasRenderingContext2D, letter: Letter, st: TraceState, sc: number, color: string) {
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(10, tol * 1.1 * sc)
    letter.paths.forEach((p, pi) => {
      if (pi < st.stroke || st.done) { strokePath(ctx, p.pts, sc); ctx.stroke() }
      else if (pi === st.stroke && st.progress > 0) {
        const upto = p.pts.filter((_, k) => p.cum[k] <= st.progress)
        if (upto.length > 1) { strokePath(ctx, upto, sc); ctx.stroke() }
      }
    })
    const dot = Math.max(10, Math.min(16, 8 + sc * 3.5))
    letter.paths.map((p, pi) => [p, pi] as const).reverse().forEach(([p, pi]) => {
      if (st.done || pi < st.stroke) return
      const g = strokeGuide(p)
      const x = g.start.x * sc, y = g.start.y * sc
      const on = pi === st.stroke
      ctx.fillStyle = on ? C.gold : C.white
      ctx.strokeStyle = C.forest; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(x, y, on ? dot : dot * 0.75, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = C.forest; ctx.font = `800 ${on ? 14 : 11}px Nunito, system-ui, sans-serif`
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(pi + 1), x, y + 1)
      if (on && st.progress === 0) {
        const ax = x + g.dir.x * 28, ay = y + g.dir.y * 28
        ctx.strokeStyle = C.forest; ctx.lineWidth = 4
        ctx.beginPath(); ctx.moveTo(x + g.dir.x * 16, y + g.dir.y * 16); ctx.lineTo(ax, ay); ctx.stroke()
        const nx = -g.dir.y, ny = g.dir.x
        ctx.beginPath(); ctx.moveTo(ax, ay)
        ctx.lineTo(ax - g.dir.x * 9 + nx * 6, ay - g.dir.y * 9 + ny * 6)
        ctx.lineTo(ax - g.dir.x * 9 - nx * 6, ay - g.dir.y * 9 - ny * 6)
        ctx.closePath(); ctx.fillStyle = C.forest; ctx.fill()
      }
    })
  }

  const toCurrent = (e: React.PointerEvent<HTMLCanvasElement>): Pt | null => {
    if (!current || !canvas.current) return null
    const r = canvas.current.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * canvas.current.width
    const y = ((e.clientY - r.top) / r.height) * canvas.current.height
    return pointerToLetter(x, y, layout, index, capSlack)
  }

  const feed = (p: Pt) => {
    if (!current || completed.current) return
    const res = step(current, state.current, p, { tolerance: tol, snap: settings.traceSnap })
    state.current = res.state
    const ictx = ink.current?.getContext('2d')
    if (res.ink && ictx) {
      const color = letterColor(letters[index], index, word)
      ictx.strokeStyle = color; ictx.fillStyle = color; ictx.lineCap = 'round'
      ictx.lineWidth = Math.max(8, 4 * scale)
      const prev = lastInk.current
      if (prev) { ictx.beginPath(); ictx.moveTo(prev.x * scale, prev.y * scale); ictx.lineTo(res.ink.x * scale, res.ink.y * scale); ictx.stroke() }
      else { ictx.beginPath(); ictx.arc(res.ink.x * scale, res.ink.y * scale, Math.max(4, 2 * scale), 0, Math.PI * 2); ictx.fill() }
      lastInk.current = res.ink
    } else {
      lastInk.current = null
    }
    if (res.advanced) { setPct(Math.round(letterProgress(current, res.state) * 100)); setStrokeNo(res.state.stroke + 1) }
    render()
    if (res.state.done && !completed.current) { completed.current = true; onComplete() }
  }

  const pointer = useInkPointer({
    onStart: (e) => { lastInk.current = null; const p = toCurrent(e); if (p) feed(p) },
    onMove: (e) => { const p = toCurrent(e); if (p) feed(p); else lastInk.current = null },
    onEnd: () => { lastInk.current = null },
  })

  useEffect(() => { render() }) // redraw when layout/index changes after paint

  // Portrait fallback only: touch cannot scroll the paper, so keep the current letter in view for the child.
  useEffect(() => {
    const sc = scroller.current
    if (!sc || avail.fit || !layout.scroll) return
    const slot = letterSlot(Math.min(index, letters.length - 1), layout)
    sc.scrollLeft = Math.max(0, slot.x + layout.size * 0.5 - sc.clientWidth / 2)
  }, [index, layout, avail.fit, letters.length])

  if (!letters.length) return <p className="notice">No letters to trace.</p>
  const ch = letters[index]
  const strokes = current?.paths.length ?? 0
  return (
    <div className="word-trace" ref={wrap}>
      <div className={`word-trace-scroller${avail.fit ? ' is-fit' : ''}`} ref={scroller}>
        <canvas
          ref={canvas}
          className="trace-canvas handwriting-paper word-trace-canvas"
          role="img"
          aria-label={current
            ? `Trace the word ${word}. Now the letter ${ch}. Start at the gold dot number ${strokeNo} and follow the arrow. Stroke ${Math.min(strokeNo, strokes)} of ${strokes}.`
            : `The word ${word}`}
          {...pointer}
        />
      </div>
      {current && (
        <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Letter ${ch} progress`}>
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}
