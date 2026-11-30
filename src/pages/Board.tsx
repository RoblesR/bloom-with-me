import { useCallback, useEffect, useState } from 'react'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import { Sideboard } from '../components/Sideboard'
import { pictogramFor } from '../lib/board/concepts'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { addPhrase, deletePhrase, listPhrases, rankPhrases, recordUse, type SavedPhrase } from '../lib/phrases/phrases'

export function Board() {
  const { child } = useCurrentChild()
  const [current, setCurrent] = useState<{ phrase: string; nonce: number } | null>(null)
  const [parentMode, setParentMode] = useState(false)
  const [phrases, setPhrases] = useState<SavedPhrase[]>([])

  const refresh = useCallback(async () => setPhrases(rankPhrases(await listPhrases())), [])
  useEffect(() => { refresh() }, [refresh])

  const play = async (p: SavedPhrase) => {
    setCurrent({ phrase: p.text, nonce: Date.now() })
    await recordUse(p.id)
    refresh()
  }

  const typed = async (text: string) => {
    const p = await addPhrase(text, undefined)
    await play(p)
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>Talk board</h1>
        <label className="row" style={{ flexDirection: 'row', fontWeight: 700 }}>
          <input type="checkbox" checked={parentMode} onChange={(e) => setParentMode(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
          Grown-up mode (add photos, remove phrases)
        </label>
      </div>
      {current && <TripleOutput phrase={current.phrase} nonce={current.nonce} parentMode={parentMode} />}
      <h2 className="sr-only">Saved phrases, most used first</h2>
      <div className="phrase-grid" role="list" aria-label="Saved phrases, most used first">
        {phrases.map((p) => (
          <div role="listitem" key={p.id} className="stack" style={{ gap: '.3rem' }}>
            <button type="button" className="phrase-btn" onClick={() => play(p)} style={{ width: '100%' }}>
              <Pictogram id={pictogramFor(p.text, child?.sex)} size={56} label="" />
              <span>{p.text}</span>
            </button>
            {parentMode && (
              <button type="button" className="btn small secondary" onClick={async () => { await deletePhrase(p.id); refresh() }}>
                Remove<span className="sr-only"> {p.text}</span>
              </button>
            )}
          </div>
        ))}
      </div>
      <Sideboard onSubmit={typed} />
    </div>
  )
}
