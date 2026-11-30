import { useEffect, useRef, useState } from 'react'
import { TopBarTools } from '../components/TopBar'
import { InkRegion } from '../components/InkRegion'
import { useInkPointer } from '../lib/ui/useInkPointer'
import { WordLoopView } from '../components/WordLoopView'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { recordTracing } from '../lib/progress/tracing'

const COLORS = [
  { name: 'Forest', value: '#1E4A32' },
  { name: 'Coral', value: '#B84332' },
  { name: 'Gold', value: '#C8922A' },
  { name: 'Sage', value: '#6E8F62' },
]

/** Homework mode: a free tracing canvas for schoolwork (no letter constraints). Optional photo of the worksheet underneath. */
export function Homework() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState(COLORS[0].value)
  const [size, setSize] = useState(10)
  const [bg, setBg] = useState<string | null>(null)
  const [wordInput, setWordInput] = useState('')
  const [word, setWord] = useState<string | null>(null)
  const { child } = useCurrentChild()
  const last = useRef<{ x: number; y: number } | null>(null)
  const W = 1000, H = 700

  useEffect(() => () => { if (bg) URL.revokeObjectURL(bg) }, [bg])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const line = (p: { x: number; y: number }) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath()
    const a = last.current ?? p
    ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y); ctx.stroke()
    last.current = p
  }

  const pointer = useInkPointer({
    onStart: (e) => { last.current = null; line(pos(e)) },
    onMove: (e) => line(pos(e)),
    onEnd: () => { last.current = null },
  })

  const wordForm = (
    <form className="row" onSubmit={(e) => { e.preventDefault(); const w = wordInput.toUpperCase().replace(/[^A-Z ]/g, '').trim(); if (w) setWord(w) }}>
      <label><span className="sr-only">Homework spelling word</span><input value={wordInput} onChange={(e) => setWordInput(e.target.value)} placeholder="Spelling word" size={12} /></label>
      <button className="btn small" type="submit">Practice word</button>
    </form>
  )

  if (word) return (
    <div className="stack">
      <TopBarTools>
        {wordForm}
        <button type="button" className="btn small secondary" onClick={() => setWord(null)}>Free drawing</button>
      </TopBarTools>
      <h1>Homework word: {word.toLowerCase()}</h1>
      <WordLoopView key={word} word={word}
        onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
        onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }} />
    </div>
  )

  return (
    <div className="stack">
      <h1>Homework</h1>
      <p className="muted small-print">Free drawing for schoolwork. Crayons, worksheet photo and Clear are in the bar at the top. Type a spelling word up there to trace, fingerspell and sign it.</p>
      <TopBarTools>
        {wordForm}
        <div className="row" role="radiogroup" aria-label="Crayon color">
          {COLORS.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={color === c.value} aria-label={c.name} className="btn small"
              style={{ background: c.value, borderColor: color === c.value ? 'var(--gold)' : c.value, borderWidth: color === c.value ? 5 : 3 }} onClick={() => setColor(c.value)} />
          ))}
        </div>
        <label>Crayon size<input type="range" min={4} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label className="btn small secondary" style={{ flexDirection: 'row' }}>
          Worksheet photo<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setBg(URL.createObjectURL(f)) }} />
        </label>
        <button type="button" className="btn small secondary" onClick={() => canvas.current?.getContext('2d')?.clearRect(0, 0, W, H)}>Clear</button>
        {bg && <button type="button" className="btn small secondary" onClick={() => setBg(null)}>Remove photo</button>}
      </TopBarTools>
      <InkRegion label="Homework writing area">
        <div className="homework-wrap" style={{ backgroundImage: bg ? `url(${bg})` : undefined }}>
          <canvas ref={canvas} width={W} height={H} className="homework-canvas" aria-label="Homework drawing space" role="img"
            {...pointer} />
        </div>
      </InkRegion>
    </div>
  )
}
