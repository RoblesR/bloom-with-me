import { useEffect, useRef, useState } from 'react'
import { GrownUpGate } from './GrownUpGate'
import { isGrownUpMode } from '../lib/board/boardAccess'
import { addCustomWord, cleanWord } from '../lib/lessons/customWords'
import { includeInDaySet } from '../lib/lessons/daily'
import { translate } from '../lib/i18n/translations'
import { compressImage } from '../lib/board/compressImage'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { builtInDefinition } from '../lib/cards/definitions'
import { sharedDefinition } from '../lib/shared/sharedCards'
import { PublishToSharedButton } from './SharedCards'

/**
 * Teacher/grown-up form: a new word the student can trace and practice. English word, optional Spanish name,
 * optional definition, optional picture from their own camera or files. No sign video is made: the sign step
 * says "sign video coming soon" and moves on unless a real clip is attached to the word.
 * `initialWord` comes from "Text to assignment" (the extracted word, still editable here before anything is saved).
 */
export function CustomWordDialog({ initialWord = '', onClose }: { initialWord?: string; onClose: () => void }) {
  const { child } = useCurrentChild()
  const [word, setWord] = useState(initialWord)
  const [es, setEs] = useState('')
  const [def, setDef] = useState('')
  const [picture, setPicture] = useState<Blob | null>(null)
  const [gate, setGate] = useState(false)
  const [error, setError] = useState('')
  const [added, setAdded] = useState<string | null>(null)
  const [inSet, setInSet] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const clean = cleanWord(word)
  const known = clean ? translate(clean.toLowerCase(), 'es') : null
  const knownDef = clean ? (sharedDefinition(clean) ?? builtInDefinition(clean)) : undefined
  const needsDef = !def.trim() && !knownDef
  useEffect(() => { setEs((cur) => (cur ? cur : known ?? '')) }, [known])

  const save = async () => {
    if (!clean) { setError('Type the word first.'); return }
    if (needsDef) { setError('Add a short definition so the back of the card can explain the word.'); return }
    try {
      const made = await addCustomWord({ word: clean, es: es.trim() && es.trim().toLowerCase() !== (known ?? '').toLowerCase() ? es : undefined, definition: def, picture })
      setAdded(made?.word ?? clean); setError('')
    } catch { setError('That did not save. Please try again.') }
  }
  const submit = () => { if (isGrownUpMode()) void save(); else setGate(true) }
  const pick = async (f?: File) => { if (!f) return; try { setPicture(await compressImage(f)) } catch { setError('That picture could not be used.') } }

  return (
    <div className="clip-dialog-backdrop">
      <form className="clip-dialog card stack" role="dialog" aria-modal="true" aria-labelledby="cw-h" data-testid="custom-word-dialog" style={{ maxWidth: 480 }}
        onSubmit={(e) => { e.preventDefault(); if (!added) submit() }}>
        <h2 id="cw-h" style={{ margin: 0 }}>New word to practice</h2>
        {added ? (
          <div className="stack" data-testid="custom-word-added">
            <p role="status" style={{ margin: 0 }}>“{added.toLowerCase()}” is ready. {child ? `${child.name} can trace it now.` : 'Students can trace it now.'} It has no sign video yet, so that step will say “sign video coming soon”.</p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn" disabled={inSet} onClick={async () => { await includeInDaySet(child?.id, added); setInSet(true) }}>{inSet ? 'In today’s words ✓' : 'Add to today’s words'}</button>
              <PublishToSharedButton word={added} />
              <button type="button" className="btn secondary" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <>
            <label>Word to practice (English)
              <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={30} autoFocus data-testid="cw-word" />
            </label>
            <label>Spanish name (optional){known ? ' · we already know this one' : ''}
              <input value={es} onChange={(e) => setEs(e.target.value)} maxLength={40} data-testid="cw-es" />
            </label>
            <label>Short definition{knownDef ? ' (optional · we already have one)' : ' (required)'}
              <input value={def} onChange={(e) => setDef(e.target.value)} maxLength={160} placeholder="A short, kid-friendly sentence" data-testid="cw-def" required={!knownDef} />
            </label>
            <div className="row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn small secondary" onClick={() => camera.current?.click()}>Take a photo</button>
              <button type="button" className="btn small secondary" onClick={() => picker.current?.click()}>Choose a picture</button>
              {picture && <span className="badge" data-testid="cw-picture">Picture added</span>}
              <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Camera for the new word" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
              <input ref={picker} type="file" accept="image/*" hidden aria-label="Picture file for the new word" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
            </div>
            {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
            <div className="row">
              <button className="btn" type="submit" disabled={!clean || needsDef}>Create word</button>
              <button className="btn secondary" type="button" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}
      </form>
      {gate && <GrownUpGate reason="To add a word" onCancel={() => setGate(false)} onPass={() => { setGate(false); void save() }} />}
    </div>
  )
}
