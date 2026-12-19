import { useEffect, useRef, useState } from 'react'
import { useDeliberateTaps } from '../lib/ui/useDeliberateTaps'
import { useSession } from '../lib/auth/Session'
import { talkLabel } from '../lib/roles/talkLabel'
import { useT } from '../lib/i18n/ui'
import { listPhrases, rankPhrases, type SavedPhrase } from '../lib/phrases/phrases'
import { canManageBoard } from '../lib/board/boardAccess'
import { TextToAssignment } from './TextToAssignment'

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', "'"],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '?'],
]

/**
 * Adult side keyboard: a live communicator for talking TO the child.
 * Speak says, signs, and shows a flashcard. It does not save the phrase.
 * Suggestions come from usage ranking and only fill the field.
 */
export function Sideboard({ onSubmit, onTyping }: { onSubmit: (text: string) => void; onTyping?: () => void }) {
  const { parent, isAdmin, isStaff, isTeacher, isSigner } = useSession()
  // Both modes (Homework = at home doing the teacher's assignments, School) keep the grown-up assignment tools.
  const teacherTools = canManageBoard({ signedIn: !!parent, isAdmin, isStaff, isTeacher, isSigner })
  const t = useT()
  const label = t(talkLabel({ signedIn: !!parent, isAdmin, isStaff, isTeacher }))
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [shift, setShift] = useState(true)
  const [hints, setHints] = useState<SavedPhrase[]>([])
  const field = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLElement>(null)
  useDeliberateTaps(panel)

  useEffect(() => { if (open) field.current?.focus() }, [open])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    let alive = true
    listPhrases().then((list) => { if (alive) setHints(rankPhrases(list)) })
    return () => { alive = false }
  }, [open])

  const change = (t: string) => { setText(t); onTyping?.() }
  const press = (k: string) => {
    change(text + (shift ? k : k.toLowerCase()))
    setShift(false)
  }
  const speak = () => {
    const t = text.trim()
    if (!t) return
    onSubmit(t)
    setText(''); setShift(true); setOpen(false)
  }

  const q = text.trim().toLowerCase()
  const suggestions = q
    ? hints.filter((p) => p.text.toLowerCase().includes(q) && p.text.toLowerCase() !== q).slice(0, 5)
    : hints.slice(0, 5)

  return (
    <>
      <button type="button" className="btn small coral sideboard-tab" aria-expanded={open} aria-controls="sideboard"
        aria-label={open ? 'Close' : 'Type a phrase'} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">⌨</span>
        <span className="sideboard-tab-label">{open ? 'Close' : 'Type a phrase'}</span>
      </button>
      <aside ref={panel} id="sideboard" className={`sideboard ${open ? 'open' : ''}`} aria-label={label} aria-hidden={!open} inert={!open}>
        <h2>{label}</h2>
        <section className="stack" aria-label="Text to talk" data-testid="text-to-talk" style={{ gap: '.4rem' }}>
        <h3 style={{ margin: 0 }}>Text to talk</h3>
        <p className="muted">Type what you want to say. Speak will say it, show it in English and Spanish, sign it with our real signer clips where we have them, and show a picture. It never makes a tracing card or lesson, and it is not saved unless you choose Yes afterward.</p>
        <label>
          <span className="sr-only">Phrase</span>
          <textarea ref={field} rows={2} value={text} onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); speak() } }}
            placeholder="I want to go to the restroom" />
        </label>
        {suggestions.length > 0 && (
          <ul className="sideboard-hints" aria-label="Suggestions">
            {suggestions.map((p) => (
              <li key={p.id}>
                <button type="button" className="btn small secondary" onClick={() => change(p.text)}>{p.text}</button>
              </li>
            ))}
          </ul>
        )}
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
            <button type="button" className="osk-key space" onClick={() => change(text + ' ')}>space</button>
            <button type="button" className="osk-key wide" onClick={() => change(text.slice(0, -1))} aria-label="Delete">⌫</button>
          </div>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={speak} disabled={!text.trim()}>Speak</button>
          <button type="button" className="btn secondary" onClick={() => setOpen(false)}>Close</button>
        </div>
        </section>
        {teacherTools && <TextToAssignment />}
      </aside>
    </>
  )
}
