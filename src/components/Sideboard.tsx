import { useEffect, useRef, useState } from 'react'
import { useDeliberateTaps } from '../lib/ui/useDeliberateTaps'

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', "'"],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '?'],
]

/**
 * Parent sideboard: a top-bar button opens a slide-out on-screen keyboard. A phrase typed
 * here is saved forever and said right away on all three channels.
 */
export function Sideboard({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [shift, setShift] = useState(true)
  const field = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLElement>(null)
  useDeliberateTaps(panel)

  useEffect(() => { if (open) field.current?.focus() }, [open])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const press = (k: string) => {
    setText((t) => t + (shift ? k : k.toLowerCase()))
    setShift(false)
  }
  const submit = () => {
    const t = text.trim()
    if (!t) return
    onSubmit(t)
    setText(''); setShift(true); setOpen(false)
  }

  return (
    <>
      <button type="button" className="btn small coral sideboard-tab" aria-expanded={open} aria-controls="sideboard"
        aria-label={open ? 'Close' : 'Type a phrase'} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">⌨</span>
        <span className="sideboard-tab-label">{open ? 'Close' : 'Type a phrase'}</span>
      </button>
      <aside ref={panel} id="sideboard" className={`sideboard ${open ? 'open' : ''}`} aria-label="Parent keyboard" aria-hidden={!open} inert={!open}>
        <h2>Type a phrase</h2>
        <p className="muted">Type it once. It is saved, signed, and spoken every time after.</p>
        <label>
          <span className="sr-only">Phrase</span>
          <textarea ref={field} rows={2} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }}
            placeholder="Do you want some water?" />
        </label>
        <div className="osk" role="group" aria-label="On-screen keyboard">
          {ROWS.map((row, r) => (
            <div className="osk-row" key={r}>
              {row.map((k) => (
                <button type="button" key={k} className="osk-key" onClick={() => press(k)} aria-label={k === ' ' ? 'space' : k}>
                  {shift ? k : k.toLowerCase()}
                </button>
              ))}
            </div>
          ))}
          <div className="osk-row">
            <button type="button" className={`osk-key wide ${shift ? 'on' : ''}`} aria-pressed={shift} onClick={() => setShift((s) => !s)}>Shift</button>
            <button type="button" className="osk-key space" onClick={() => setText((t) => t + ' ')}>space</button>
            <button type="button" className="osk-key wide" onClick={() => setText((t) => t.slice(0, -1))} aria-label="Delete">⌫</button>
          </div>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={submit} disabled={!text.trim()}>Save and say it</button>
          <button type="button" className="btn secondary" onClick={() => setOpen(false)}>Close</button>
        </div>
      </aside>
    </>
  )
}
