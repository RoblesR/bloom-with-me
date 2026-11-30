import { useState } from 'react'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import { PRESET_PHRASES } from '../lib/board/presets'
import { pictogramFor } from '../lib/board/concepts'
import { useCurrentChild } from '../lib/profile/CurrentChild'

export function Board() {
  const { child } = useCurrentChild()
  const [current, setCurrent] = useState<{ phrase: string; nonce: number } | null>(null)
  const [parentMode, setParentMode] = useState(false)
  const [draft, setDraft] = useState('')

  const play = (phrase: string) => setCurrent({ phrase, nonce: Date.now() })

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>Talk board</h1>
        <label className="row" style={{ flexDirection: 'row', fontWeight: 700 }}>
          <input type="checkbox" checked={parentMode} onChange={(e) => setParentMode(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
          Grown-up mode (add photos)
        </label>
      </div>
      {current && (
        <TripleOutput phrase={current.phrase} nonce={current.nonce} parentMode={parentMode} />
      )}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) play(draft.trim()) }}>
        <label style={{ flex: 1 }}>
          <span className="sr-only">Type a phrase to say</span>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type anything, e.g. Do you want pizza or tacos?" style={{ width: '100%' }} />
        </label>
        <button className="btn" type="submit">Say it</button>
      </form>
      <div className="phrase-grid" role="list" aria-label="Phrases">
        {PRESET_PHRASES.map((p) => (
          <div role="listitem" key={p}>
            <button type="button" className="phrase-btn" onClick={() => play(p)} style={{ width: '100%' }}>
              <Pictogram id={pictogramFor(p, child?.sex)} size={56} label="" />
              <span>{p}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
