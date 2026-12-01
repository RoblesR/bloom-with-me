import { useCallback, useEffect, useRef, useState } from 'react'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import { TopBarTools, usePhraseHandlerRegistry } from '../components/TopBar'
import { pictogramFor } from '../lib/board/concepts'
import { mainSubject } from '../lib/board/subject'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { ConfusionDetector, logConfusion } from '../lib/confusion/confusion'
import { planOutput } from '../lib/board/plan'
import { greeting } from '../lib/profile/children'
import { deletePhrase, isSeedPhrase, listPhrases, onPhrasesChange, rankPhrases, recordUse, resetSeedPhrases, undoDeletePhrase, updatePhrase, type SavedPhrase } from '../lib/phrases/phrases'

export function Board() {
  const { child } = useCurrentChild()
  const [current, setCurrent] = useState<{ phrase: string; nonce: number } | null>(null)
  const [parentMode, setParentMode] = useState(false)
  const [phrases, setPhrases] = useState<SavedPhrase[]>([])
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [undo, setUndo] = useState<string | null>(null)

  const refresh = useCallback(async () => setPhrases(rankPhrases(await listPhrases())), [])
  useEffect(() => { refresh(); return onPhrasesChange(() => { refresh() }) }, [refresh])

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

  // Keyboard Speak is handled in Layout (no auto-save). This only lets the board notice the text.
  const typedRef = useRef(async (text: string) => { setCurrent({ phrase: text, nonce: Date.now() }) })
  useEffect(() => { typedRef.current = async (text: string) => { setCurrent({ phrase: text, nonce: Date.now() }) } })
  const registry = usePhraseHandlerRegistry()
  useEffect(() => { registry.set((t) => typedRef.current(t)); return () => registry.set(null) }, [registry])

  useEffect(() => {
    if (!undo) return
    const t = window.setTimeout(() => setUndo(null), 8000)
    return () => window.clearTimeout(t)
  }, [undo])

  const pictureId = (text: string) => mainSubject(text, child?.sex)?.pictogram ?? pictogramFor(text, child?.sex)

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{child ? greeting(child.name) : 'Talk board'}</h1>
        <TopBarTools>
          <label className="row topbar-toggle" style={{ flexDirection: 'row', fontWeight: 700 }}>
            <input type="checkbox" checked={parentMode} onChange={(e) => setParentMode(e.target.checked)} style={{ width: 28, minHeight: 28 }} />
            Grown-up mode (add photos, edit phrases)
          </label>
        </TopBarTools>
      </div>
      {current && <TripleOutput phrase={current.phrase} nonce={current.nonce} parentMode={parentMode} onChildResponse={() => detector.current!.onResponse()} />}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="sr-only">Saved phrases, most used first</h2>
        <button type="button" className="btn small secondary" onClick={async () => { await resetSeedPhrases(); refresh() }}>Reset starter phrases</button>
      </div>
      {undo && (
        <p className="notice" role="status">
          Removed “{undo}”.
          <button type="button" className="btn small" onClick={async () => { await undoDeletePhrase(); setUndo(null); refresh() }}>Undo</button>
        </p>
      )}
      <div className="phrase-grid" role="list" aria-label="Saved phrases, most used first">
        {phrases.map((p) => (
          <div role="listitem" key={p.id} className="stack" style={{ gap: '.3rem' }}>
            {editing?.id === p.id ? (
              <form className="stack" onSubmit={async (e) => { e.preventDefault(); await updatePhrase(p.id, editing.text); setEditing(null); refresh() }}>
                <label>
                  <span className="sr-only">Edit phrase</span>
                  <input value={editing.text} onChange={(e) => setEditing({ id: p.id, text: e.target.value })} aria-label="Edited phrase" />
                </label>
                <div className="row">
                  <button type="submit" className="btn small">Save</button>
                  <button type="button" className="btn small secondary" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <button type="button" className="phrase-btn" onClick={() => play(p)} style={{ width: '100%' }}>
                  <Pictogram id={pictureId(p.text)} size={56} label="" />
                  <span>{p.text}</span>
                </button>
                <div className="row" style={{ gap: '.3rem' }}>
                  <button type="button" className="btn small secondary" aria-label={`Edit ${p.text}`} onClick={() => setEditing({ id: p.id, text: p.text })}>✎</button>
                  <button type="button" className="btn small secondary" onClick={async () => { const gone = await deletePhrase(p.id); setUndo(gone?.text ?? p.text); refresh() }}>
                    Remove<span className="sr-only"> {p.text}</span>
                  </button>
                  {isSeedPhrase(p) && p.seedOf && p.text !== p.seedOf && (
                    <span className="muted small-print">Starter phrase</span>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {parentMode && <p className="muted small-print">Grown-up mode also lets you add your own photo on the picture cards above.</p>}
    </div>
  )
}
