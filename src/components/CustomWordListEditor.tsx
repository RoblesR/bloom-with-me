import { useEffect, useMemo, useRef, useState } from 'react'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useProduceWords } from '../lib/lessons/produce'
import { ZOO_ANIMALS, ZOO_GROUPS } from '../lib/lessons/zooAnimals'
import { FOOD_ITEMS } from '../lib/board/foodGroups'
import { ABC_PAIRS, isAbcPair } from '../lib/lessons/abc'
import { FARM_ANIMAL_WORDS } from '../lib/lessons/farmAnimals'
import {
  addToList, combinedWords, moveInList, parseTypedWords, removeFromList, usePracticeList, type TeacherItemLike,
} from '../lib/lessons/customWordList'

export const STARTER_WORDS = ['APPLE', 'WATER', 'MOM', 'DAD', 'DOG', 'CAT', 'HELP', 'YES', 'NO', 'PLAY']
const up = (s: string) => s.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim()

/** Grouped chips of the built-in flashcards a parent can tap to add. */
export function useWordGroups(): { id: string; label: string; words: string[] }[] {
  const produce = useProduceWords()
  return useMemo(() => {
    const food = [...new Set(FOOD_ITEMS.filter((f) => f.group === 'fast' || f.group === 'home' || f.group === 'candy').map((f) => up(f.text)))]
    const zoo = (g: string) => ZOO_ANIMALS.filter((a) => a.group === g).map((a) => a.word)
    const groups = [
      { id: 'produce', label: 'Fruits & Vegetables', words: [...new Set(produce.map((p) => up(p.word)))] },
      { id: 'food', label: 'Foods & Drinks', words: food },
      ...ZOO_GROUPS.map((g) => ({ id: g.id, label: g.label, words: zoo(g.id) })),
      { id: 'farm', label: 'Farm Animals', words: [...FARM_ANIMAL_WORDS] },
    ]
    // Each word once: a starter word that has its own section (APPLE in Fruits, WATER in Foods & Drinks, DOG and CAT in Animals)
    // is listed there only, not again under Starter words.
    const inSection = new Set(groups.flatMap((g) => g.words))
    return [
      { id: 'starter', label: 'Starter words', words: STARTER_WORDS.filter((w) => !inSection.has(w)) },
      ...groups,
      // Alphabet pairs Aa–Zz, each once, in alphabet order.
      { id: 'alphabet', label: 'Alphabet (Aa–Zz)', words: [...ABC_PAIRS] },
    ]
  }, [produce])
}

/**
 * Parent Practice List editor: tap built-in words, type any word (a name, a family word), reorder, remove, clear,
 * then practice the list (or the teacher's assignment plus the parent's extras). For every parent, signed in or not.
 */
export function CustomWordListEditor({ onClose, onPractice, teacherItems = [] }: {
  onClose: () => void
  /** Start practicing these words in order. */
  onPractice: (words: string[], mode: 'mine' | 'combined') => void
  teacherItems?: readonly TeacherItemLike[]
}) {
  const { child } = useCurrentChild()
  const { list, save } = usePracticeList(child?.id)
  const groups = useWordGroups()
  const [typed, setTyped] = useState('')
  const words = list.words
  const combined = combinedWords(teacherItems, words)
  const teacherCount = combinedWords(teacherItems, []).length
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const setWords = (next: string[]) => save({ words: next, mode: list.mode })
  const toggle = (w: string) => setWords(words.includes(w) ? removeFromList(words, w) : addToList(words, [w]))
  const abcAll = ABC_PAIRS.every((p) => words.includes(p))
  const selectAllAbc = () => setWords(addToList(words, ABC_PAIRS))
  const clearAbc = () => setWords(words.filter((w) => !isAbcPair(w)))
  const addTyped = () => { const add = parseTypedWords(typed); if (add.length) setWords(addToList(words, add)); setTyped('') }
  const who = child ? `${child.name}’s` : 'My child’s'

  return (
    <div className="clip-dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card stack" role="dialog" aria-modal="true" aria-label="My child’s word list" data-testid="practice-list-editor"
        style={{ width: 'min(720px, 100%)', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>📝 {who} word list</h2>
          <button ref={closeRef} type="button" className="btn small secondary" onClick={onClose} aria-label="Close word list">Close</button>
        </div>
        <p className="muted small-print" style={{ margin: 0 }}>
          Pick the words you want your child to trace, spell and sign. Tap a word to add or remove it, or type your own.
          {teacherCount > 0 && ' Your child’s teacher assignment stays as it is; your words are extra practice on top.'}
        </p>

        <section className="stack" aria-label="Words in my list" style={{ gap: '.4rem' }}>
          <strong>My list ({words.length})</strong>
          {!words.length ? <p className="muted small-print" style={{ margin: 0 }}>No words yet. Tap some below or type your own.</p> : (
            <ol data-testid="practice-list" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '.3rem' }}>
              {words.map((w, i) => (
                <li key={w} className="row" style={{ alignItems: 'center', gap: '.3rem', flexWrap: 'nowrap' }}>
                  <span className="badge" style={{ minWidth: '2rem', textAlign: 'center' }}>{i + 1}</span>
                  <strong style={{ flex: 1 }}>{w}</strong>
                  <button type="button" className="btn small secondary" disabled={i === 0} aria-label={`Move ${w} up`} onClick={() => setWords(moveInList(words, i, -1))}>↑</button>
                  <button type="button" className="btn small secondary" disabled={i === words.length - 1} aria-label={`Move ${w} down`} onClick={() => setWords(moveInList(words, i, 1))}>↓</button>
                  <button type="button" className="btn small secondary" aria-label={`Remove ${w} from my list`} onClick={() => setWords(removeFromList(words, w))}>×</button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <form className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); addTyped() }}>
          <label style={{ flex: 1, minWidth: 180 }}>
            <span className="sr-only">Type your own words</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your own words, e.g. Jayden, Grandma" maxLength={120} style={{ width: '100%' }} />
          </label>
          <button className="btn small" type="submit">Add word</button>
        </form>

        {groups.map((g) => (
          <section key={g.id} className="stack" aria-label={g.label} style={{ gap: '.3rem' }}>
            {g.id === 'alphabet' ? (
              <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '.35rem' }}>
                <strong>{g.label}</strong>
                <button type="button" className="btn small secondary" data-testid="abc-select-all" disabled={abcAll} onClick={selectAllAbc}>Select all A–Z</button>
                <button type="button" className="btn small secondary" data-testid="abc-clear" disabled={!ABC_PAIRS.some((p) => words.includes(p))} onClick={clearAbc}>Clear A–Z</button>
              </div>
            ) : <strong>{g.label}</strong>}
            <div className="row" role="group" aria-label={`${g.label} words`} style={{ flexWrap: 'wrap', gap: '.35rem' }}>
              {g.words.map((w) => {
                const on = words.includes(w)
                return (
                  <button key={w} type="button" className={`btn small ${on ? '' : 'secondary'}`} aria-pressed={on} onClick={() => toggle(w)}
                    style={{ minHeight: 36 }} aria-label={isAbcPair(w) ? w[0] + ' ' + w[1] : undefined}>{on ? '✓ ' : '+ '}{w}</button>
                )
              })}
            </div>
          </section>
        ))}

        <div className="row" style={{ flexWrap: 'wrap', position: 'sticky', bottom: 0, background: 'var(--white)', padding: '.4rem 0' }}>
          <button type="button" className="btn" disabled={!words.length} data-testid="practice-my-list"
            onClick={() => { save({ words, mode: 'mine' }); onPractice(words, 'mine') }}>▶ Practice this list</button>
          {teacherCount > 0 && (
            <button type="button" className="btn secondary" data-testid="practice-combined"
              onClick={() => { save({ words, mode: 'combined' }); onPractice(combined, 'combined') }}>▶ Teacher’s assignment + my extras</button>
          )}
          {words.length > 0 && <button type="button" className="btn small secondary" onClick={() => save({ words: [], mode: 'off' })}>Clear list</button>}
        </div>
      </div>
    </div>
  )
}
