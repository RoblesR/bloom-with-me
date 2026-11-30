import { useCallback, useEffect, useRef, useState } from 'react'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import { TopBarTools, usePhraseHandlerRegistry } from '../components/TopBar'
import { pictogramFor } from '../lib/board/concepts'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { ConfusionDetector, logConfusion } from '../lib/confusion/confusion'
import { planOutput } from '../lib/board/plan'
import { greeting } from '../lib/profile/children'
import { addPhrase, deletePhrase, listPhrases, rankPhrases, recordUse, type SavedPhrase } from '../lib/phrases/phrases'

export function Board() {
  const { child } = useCurrentChild()
  const [current, setCurrent] = useState<{ phrase: string; nonce: number } | null>(null)
  const [parentMode, setParentMode] = useState(false)
  const [phrases, setPhrases] = useState<SavedPhrase[]>([])

  const refresh = useCallback(async () => setPhrases(rankPhrases(await listPhrases())), [])
  useEffect(() => { refresh() }, [refresh])

  // Confusion signal: logged quietly for the parent review page, never shown here.
  const childRef = useRef(child)
  childRef.current = child
  const detector = useRef<ConfusionDetector | null>(null)
  if (!detector.current) {
    detector.current = new ConfusionDetector(({ phrase, signal, timestamp }) => {
      const c = childRef.current
      logConfusion({ childId: c?.id ?? null, childName: c?.name ?? 'No child selected', phrase, signal, timestamp })
    })
  }
  useEffect(() => {
    const d = detector.current!
    const t = setInterval(() => d.tick(Date.now()), 1000)
    return () => { clearInterval(t); d.onLeave(Date.now()) }
  }, [])

  const play = async (p: SavedPhrase) => {
    const plan = planOutput(p.text, child?.sex)
    detector.current!.onPhrase(p.text, Date.now(), plan.picture.kind === 'choices' || plan.answerCards)
    setCurrent({ phrase: p.text, nonce: Date.now() })
    await recordUse(p.id)
    refresh()
  }

  const typed = async (text: string) => {
    const p = await addPhrase(text, undefined)
    await play(p)
  }
  const typedRef = useRef(typed)
  useEffect(() => { typedRef.current = typed })
  const registry = usePhraseHandlerRegistry()
  useEffect(() => { registry.set((t) => typedRef.current(t)); return () => registry.set(null) }, [registry])

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{child ? greeting(child.name) : 'Talk board'}</h1>
        <TopBarTools>
          <label className="row topbar-toggle" style={{ flexDirection: 'row', fontWeight: 700 }}>
            <input type="checkbox" checked={parentMode} onChange={(e) => setParentMode(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
            Grown-up mode (add photos, remove phrases)
          </label>
        </TopBarTools>
      </div>
      {current && <TripleOutput phrase={current.phrase} nonce={current.nonce} parentMode={parentMode} onChildResponse={() => detector.current!.onResponse()} />}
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
    </div>
  )
}
