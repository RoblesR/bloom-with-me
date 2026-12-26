import { useEffect, useMemo, useState } from 'react'
import { produceWords } from '../lib/lessons/produce'
import { ZOO_ANIMALS } from '../lib/lessons/zooAnimals'
import { FARM_ANIMAL_WORDS } from '../lib/lessons/farmAnimals'
import { loadPracticeList, PRACTICE_LIST_EVENT } from '../lib/lessons/customWordList'
import {
  LETTERS, LEARNED_EVENT, addCustom, buildWordGroups, displayWord, emptyLearned, filterGroups, learnedCounts, learnedKey, learnedSummary,
  loadLearned, parseTypedItems, removeCustom, saveLearned, setChecked,
  type CheckField, type CustomField, type LearnedIndependently,
} from '../lib/progress/learnedIndependently'
import './learnedIndependently.css'

type Tab = 'letters' | 'words' | 'signs'
const TABS: { id: Tab; label: string }[] = [
  { id: 'letters', label: 'Letters' },
  { id: 'words', label: 'Words' },
  { id: 'signs', label: 'Sign language' },
]

function CheckPill({ label, checked, onChange, ariaLabel }: { label: string; checked: boolean; onChange: (on: boolean) => void; ariaLabel: string }) {
  return (
    <label className={`li-pill${checked ? ' li-on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={ariaLabel} />
      <span aria-hidden="true">{label}</span>
    </label>
  )
}

function LetterGrid({ field, state, onToggle, noun }: { field: 'letters' | 'signs'; state: LearnedIndependently; onToggle: (f: CheckField, item: string, on: boolean) => void; noun: string }) {
  return (
    <div className="li-letters" role="group" aria-label={`${noun} A to Z`}>
      {LETTERS.map((l) => (
        <CheckPill key={l} label={l} checked={state[field].includes(l)} onChange={(on) => onToggle(field, l, on)} ariaLabel={`${noun} ${l} learned independently`} />
      ))}
    </div>
  )
}

/**
 * "Learned independently": parent checklist of letters, words and ASL signs the child knows without having to look.
 * Saved instantly per child on this device (localStorage).
 */
export function LearnedIndependentlyCard({ childKey, childId, childName }: { childKey: string; childId: string; childName: string }) {
  const [state, setState] = useState<LearnedIndependently>(emptyLearned)
  const [tab, setTab] = useState<Tab>('letters')
  const [open, setOpen] = useState(true)
  const [query, setQuery] = useState('')
  const [signQuery, setSignQuery] = useState('')
  const [newWord, setNewWord] = useState('')
  const [newSign, setNewSign] = useState('')
  const [practice, setPractice] = useState<string[]>([])
  const [copied, setCopied] = useState('')

  // Load after mount (safe if the page is ever pre-rendered) and reload when the child changes or another tab edits it.
  useEffect(() => {
    const reload = () => setState(loadLearned(childKey))
    const reloadPractice = () => setPractice(loadPracticeList(childId).words)
    reload(); reloadPractice()
    const onLearned = (e: Event) => { if ((e as CustomEvent).detail === learnedKey(childKey)) reload() }
    const onStorage = (e: StorageEvent) => { if (e.key === learnedKey(childKey)) reload() }
    window.addEventListener(LEARNED_EVENT, onLearned)
    window.addEventListener('storage', onStorage)
    window.addEventListener(PRACTICE_LIST_EVENT, reloadPractice)
    return () => {
      window.removeEventListener(LEARNED_EVENT, onLearned)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(PRACTICE_LIST_EVENT, reloadPractice)
    }
  }, [childKey, childId])

  const update = (next: LearnedIndependently) => setState(saveLearned(childKey, next))
  const toggle = (f: CheckField, item: string, on: boolean) => update(setChecked(state, f, item, on))

  const groups = useMemo(() => {
    const produce = produceWords([])
    return buildWordGroups({
      practice,
      fruits: produce.filter((p) => p.group === 'fruits').map((p) => p.word),
      vegetables: produce.filter((p) => p.group === 'vegetables').map((p) => p.word),
      pets: ZOO_ANIMALS.filter((z) => z.group === 'pets').map((z) => z.word),
      animals: ZOO_ANIMALS.filter((z) => z.group === 'animals').map((z) => z.word),
      birds: ZOO_ANIMALS.filter((z) => z.group === 'birds').map((z) => z.word),
      reptiles: ZOO_ANIMALS.filter((z) => z.group === 'reptiles').map((z) => z.word),
      farm: FARM_ANIMAL_WORDS,
    })
  }, [practice])

  const counts = learnedCounts(state)

  const addTyped = (field: CustomField, text: string, clear: () => void) => {
    const items = parseTypedItems(text)
    if (!items.length) return
    update(addCustom(state, field, items))
    clear()
  }

  const wordList = (field: 'words' | 'signs', custom: CustomField, q: string, noun: string) => {
    const customItems = state[custom].filter((w) => !q.trim() || w.includes(q.trim().toUpperCase()))
    const shown = filterGroups(groups, q)
    const known = new Set([...groups.flatMap((g) => g.words), ...state[custom]])
    // Items checked earlier that are no longer in any list (e.g. removed from the practice list) stay visible.
    const other = state[field].filter((w) => w.length > 1 && !known.has(w) && (!q.trim() || w.includes(q.trim().toUpperCase())))
    const renderGroup = (id: string, label: string, words: readonly string[], removable: boolean) => (
      <div key={id} className="li-group">
        <strong className="li-group-title">{label}</strong>
        <div className="li-words">
          {words.map((w) => (
            <span key={w} className="li-word-wrap">
              <CheckPill label={displayWord(w)} checked={state[field].includes(w)} onChange={(on) => toggle(field, w, on)} ariaLabel={`${noun} ${displayWord(w)} learned independently`} />
              {removable && <button type="button" className="li-remove" aria-label={`Remove ${displayWord(w)} from ${childName}'s ${noun.toLowerCase()} list`} onClick={() => update(removeCustom(state, custom, w))}>×</button>}
            </span>
          ))}
        </div>
      </div>
    )
    return (
      <div className="stack" style={{ gap: '.6rem' }}>
        {customItems.length > 0 && renderGroup('custom', 'Added by you', customItems, true)}
        {shown.map((g) => renderGroup(g.id, g.label, g.words, false))}
        {other.length > 0 && renderGroup('other', 'Also checked', other, false)}
        {!shown.length && !customItems.length && !other.length && <p className="muted" style={{ margin: 0 }}>No words match "{q}". Add it below to track it.</p>}
      </div>
    )
  }

  const copySummary = async () => {
    const text = learnedSummary(childName, state)
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); setCopied('Summary copied.') ; return }
    } catch { /* fall through */ }
    setCopied('Copy is not available here. The summary is shown below.')
  }

  return (
    <section className="card stack li-card" aria-labelledby="learned-indep-h" data-testid="learned-independently">
      <div className="row li-head">
        <div>
          <h2 id="learned-indep-h" style={{ margin: 0 }}>Learned independently</h2>
          <p className="muted" style={{ margin: 0 }}>Check what {childName} already knows without having to look at it anymore. Saved right away on this device.</p>
        </div>
        <button type="button" className="btn small secondary" aria-expanded={open} aria-controls="learned-indep-body" onClick={() => setOpen((o) => !o)}>{open ? 'Hide' : 'Show'}</button>
      </div>

      <div className="row li-summary" aria-label={`${childName}'s learned summary`}>
        <span className="li-count"><strong>{counts.letters} / 26</strong> letters learned</span>
        <span className="li-count"><strong>{counts.words}</strong> {counts.words === 1 ? 'word' : 'words'} learned</span>
        <span className="li-count"><strong>{counts.signs}</strong> {counts.signs === 1 ? 'sign' : 'signs'} learned</span>
      </div>

      {open && (
        <div id="learned-indep-body" className="stack" style={{ gap: '.7rem' }}>
          <div className="row li-tabs" role="tablist" aria-label="Learned independently lists">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" id={`li-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`li-panel-${t.id}`} className={`btn small ${tab === t.id ? '' : 'secondary'}`} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </div>

          {tab === 'letters' && (
            <div role="tabpanel" id="li-panel-letters" aria-labelledby="li-tab-letters" className="stack" style={{ gap: '.5rem' }}>
              <p style={{ margin: 0 }}>Tap each letter {childName} knows without looking. <strong>{counts.letters} / 26 learned</strong></p>
              <LetterGrid field="letters" state={state} onToggle={toggle} noun="Letter" />
            </div>
          )}

          {tab === 'words' && (
            <div role="tabpanel" id="li-panel-words" aria-labelledby="li-tab-words" className="stack" style={{ gap: '.6rem' }}>
              <p style={{ margin: 0 }}>Check each word {childName} knows without looking. <strong>{counts.words} learned</strong></p>
              <input type="search" className="li-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a word…" aria-label="Find a word" />
              {wordList('words', 'customWords', query, 'Word')}
              <form className="row li-add" onSubmit={(e) => { e.preventDefault(); addTyped('customWords', newWord, () => setNewWord('')) }}>
                <input value={newWord} onChange={(e) => setNewWord(e.target.value)} placeholder="Add a word to track, e.g. Grandma" aria-label="Add a word to track" maxLength={80} />
                <button type="submit" className="btn small" disabled={!parseTypedItems(newWord).length}>Add word</button>
              </form>
            </div>
          )}

          {tab === 'signs' && (
            <div role="tabpanel" id="li-panel-signs" aria-labelledby="li-tab-signs" className="stack" style={{ gap: '.6rem' }}>
              <p style={{ margin: 0 }}>Check each sign {childName} can sign on their own, without looking at the card or avatar. <strong>{counts.signs} learned</strong></p>
              <strong className="li-group-title">ASL letter signs (A–Z): {state.signs.filter((s) => s.length === 1).length} / 26</strong>
              <LetterGrid field="signs" state={state} onToggle={toggle} noun="Sign" />
              <strong className="li-group-title">Word signs</strong>
              <input type="search" className="li-search" value={signQuery} onChange={(e) => setSignQuery(e.target.value)} placeholder="Find a sign…" aria-label="Find a sign" />
              {wordList('signs', 'customSigns', signQuery, 'Sign')}
              <form className="row li-add" onSubmit={(e) => { e.preventDefault(); addTyped('customSigns', newSign, () => setNewSign('')) }}>
                <input value={newSign} onChange={(e) => setNewSign(e.target.value)} placeholder="Add a sign to track, e.g. Thank you" aria-label="Add a sign to track" maxLength={80} />
                <button type="submit" className="btn small" disabled={!parseTypedItems(newSign).length}>Add sign</button>
              </form>
            </div>
          )}

          <details className="li-details">
            <summary>Summary for {childName}</summary>
            <pre className="li-pre" data-testid="learned-summary">{learnedSummary(childName, state)}</pre>
            <div className="row">
              <button type="button" className="btn small secondary" onClick={copySummary}>Copy summary</button>
              {copied && <span role="status" className="muted">{copied}</span>}
            </div>
          </details>
        </div>
      )}
    </section>
  )
}
