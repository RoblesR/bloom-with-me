import { useCallback, useEffect, useRef, useState } from 'react'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import type { PictogramId } from '../lib/board/concepts'
import type { ChildSex } from '../lib/profile/types'
import { PhotoOrPictogram } from '../components/PhotoOrPictogram'
import { usePhraseHandlerRegistry } from '../components/TopBar'
import { SAVED_CARD_PLAYED } from '../components/Layout'
import { pictogramFor } from '../lib/board/concepts'
import { mainSubject } from '../lib/board/subject'
import { FOOD_GROUPS, foodGroupOf, foodItemsFor, isFoodGroup, type FoodGroupId } from '../lib/board/foodGroups'
import { useSharedCards } from '../lib/shared/sharedCards'
import { isLibraryOnlyWord } from '../lib/shared/libraryWords'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { ConfusionDetector, logConfusion } from '../lib/confusion/confusion'
import { planOutput } from '../lib/board/plan'
import { useSession } from '../lib/auth/Session'
import { GrownUpGate } from '../components/GrownUpGate'
import { CelebrationOverlay } from '../components/CelebrationOverlay'
import { CustomWordDialog } from '../components/CustomWordDialog'
import { wordAnimationKeys } from '../components/CelebrationAnimation'
import { DefinitionEditor, FlipCard } from '../components/FlipCard'
import { canManageBoard, isGrownUpMode, requestEdit, setGateRequester, setGrownUpMode, useGrownUpMode, useViewerSex } from '../lib/board/boardAccess'
import { useLanguages } from '../lib/i18n/langPrefs'
import { translate } from '../lib/i18n/translations'
import { greeting } from '../lib/profile/children'
import { deletePhrase, isSeedPhrase, listPhrases, onPhrasesChange, rankPhrases, recordUse, resetSeedPhrases, undoDeletePhrase, updatePhrase, type SavedPhrase } from '../lib/phrases/phrases'

const I_WANT_STARTERS = [
  { id: 'want', label: 'I want', prefix: 'I want', placeholder: 'Add an item (e.g. blanket, toy)' },
  { id: 'eat', label: 'I want to eat', prefix: 'I want to eat', placeholder: 'Add a favorite food' },
  { id: 'drink', label: 'I want to drink', prefix: 'I want to drink', placeholder: 'Add a favorite drink' },
  { id: 'watch', label: 'I want to watch', prefix: 'I want to watch', placeholder: 'Add a favorite show (e.g. Tom and Jerry)' },
  { id: 'see', label: 'I want to see', prefix: 'I want to see', placeholder: 'Add a person or place (e.g. Grandma)' },
  { id: 'play', label: 'I want to play', prefix: 'I want to play', placeholder: 'Add a game or toy' },
  { id: 'go', label: 'I want to go', prefix: 'I want to go to', placeholder: 'Add a place (e.g. playground, library)' },
  { id: 'feel', label: 'I feel', prefix: 'I feel', placeholder: 'Add a feeling (e.g. nervous, proud, overwhelmed)' },
] as const

type StarterId = (typeof I_WANT_STARTERS)[number]['id']

const DEFAULT_STARTER_ITEMS: Partial<Record<StarterId, string[]>> = {
  go: ['Park', 'Store', 'School', 'Home'],
  feel: ['Happy', 'Sad', 'Mad', 'Angry', 'Tired', 'Sleepy', 'Hungry', 'Thirsty', 'Scared', 'Excited', 'Sick', 'Hurt'],
}

function starterItemsKey(childId: string | null | undefined) {
  return `bloom:i-want-items:${childId ?? 'device'}`
}

function loadStarterItems(childId: string | null | undefined): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(starterItemsKey(childId))
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

function saveStarterItems(childId: string | null | undefined, map: Record<string, string[]>) {
  try { localStorage.setItem(starterItemsKey(childId), JSON.stringify(map)) } catch { /* ignore */ }
}

const MASS_NOUNS = new Set([
  'water', 'milk', 'juice', 'soda', 'soda pop', 'coffee', 'rice', 'pasta',
  'bread', 'cheese', 'soup', 'cereal', 'ice cream', 'candy', 'peas', 'grapes',
  'broccoli', 'corn', 'lettuce', 'spinach', 'pizza', 'chicken', 'fish', 'fruit', 'food',
])

function combineStarterWithCard(prefix: string, cardText: string): string {
  const clean = cardText.trim()
  if (!clean) return prefix
  if (/[?.!]$/.test(clean) || clean.split(/\s+/).length > 2) return clean
  const lower = clean.toLowerCase()
  if (prefix === 'I want to go to') {
    if (lower === 'home') return 'I want to go home'
    return `I want to go to the ${lower}`
  }
  if (prefix === 'I feel') return `I feel ${lower}`
  if (prefix === 'I want to watch' || prefix === 'I want to see' || prefix === 'I want to play') return `${prefix} ${clean}`
  if (MASS_NOUNS.has(lower) || lower.endsWith('s')) return `${prefix} ${lower}`
  const article = /^[aeiou]/i.test(lower) ? 'an' : 'a'
  return `${prefix} ${article} ${lower}`
}

export function Board() {
  const { child } = useCurrentChild()
  const [current, setCurrent] = useState<{ phrase: string; nonce: number } | null>(null)
  const { parent, isAdmin, isStaff, isTeacher, isSigner } = useSession()
  const allowed = canManageBoard({ signedIn: !!parent, isAdmin, isStaff, isTeacher, isSigner })
  const [gateOpen, setGateOpen] = useState(false)
  const pending = useRef<(() => void) | null>(null)
  const unlocked = useGrownUpMode()
  /** Edit mode is on: an allowed grown-up account passed the grown-up question. */
  const parentMode = unlocked && allowed
  // Let picture / sign controls elsewhere on the board ask for the grown-up question.
  useEffect(() => {
    if (!allowed) { setGateRequester(null); return }
    setGateRequester((then) => { pending.current = then; setGateOpen(true) })
    return () => setGateRequester(null)
  }, [allowed])
  /** Run an edit action, asking the grown-up question first if edit mode is off. */
  const edit = (fn: () => void) => { if (allowed) requestEdit(fn) }
  /** Open this card's edit controls and show the card above, where its picture and sign controls are. */
  const openEdit = (p: SavedPhrase) => {
    window.dispatchEvent(new Event(SAVED_CARD_PLAYED))
    setEditing({ id: p.id, text: p.text })
    setCurrent({ phrase: p.text, nonce: Date.now() })
  }
  const sex = useViewerSex()
  const { langs } = useLanguages()
  /** Second-language lines under the English: they follow the second-language setting (top bar), and only show when a translation exists. */
  const subs = (text: string) => langs.filter((l) => l !== 'en').flatMap((l) => { const t = translate(text, l); return t ? [{ lang: l, text: t }] : [] })
  // Kid mode again: picking another child, or losing the grown-up session, locks editing.
  useEffect(() => { setGrownUpMode(false); setGateOpen(false); pending.current = null }, [child?.id, parent?.id])
  useEffect(() => () => setGrownUpMode(false), [])
  useEffect(() => { if (!allowed) setGrownUpMode(false) }, [allowed])
  const [phrases, setPhrases] = useState<SavedPhrase[]>([])
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [undo, setUndo] = useState<string | null>(null)
  const [newWord, setNewWord] = useState(false)
  const [foodTab, setFoodTab] = useState<'all' | FoodGroupId>('all')
  const [activeStarter, setActiveStarter] = useState<StarterId | null>(null)
  const [starterItems, setStarterItems] = useState<Record<string, string[]>>(() => loadStarterItems(child?.id))
  const [newStarterItem, setNewStarterItem] = useState('')
  useEffect(() => { setStarterItems(loadStarterItems(child?.id)) }, [child?.id])
  const [cheer, setCheer] = useState<{ word: string; n: number }>({ word: '', n: 0 })

  const [loaded, setLoaded] = useState(false)
  const refresh = useCallback(async () => { setPhrases(rankPhrases(await listPhrases())); setLoaded(true) }, [])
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
    window.dispatchEvent(new Event(SAVED_CARD_PLAYED))
    const activeObj = activeStarter ? I_WANT_STARTERS.find((x) => x.id === activeStarter) : null
    const spoken = activeObj ? combineStarterWithCard(activeObj.prefix, p.text) : p.text
    if (activeStarter) setActiveStarter(null)
    // Cards with a saved celebration animation dance inside their own card (kid mode and locked cards too). Speech is unchanged.
    setCheer((c) => ({ word: p.text, n: c.n + 1 }))
    const plan = planOutput(spoken, sex)
    detector.current!.onPhrase(spoken, Date.now(), plan.picture.kind === 'choices' || plan.answerCards)
    setCurrent({ phrase: spoken, nonce: Date.now() })
    await recordUse(p.id)
    refresh()
  }

  const pickStarter = (id: StarterId) => {
    const st = I_WANT_STARTERS.find((x) => x.id === id)!
    const next = activeStarter === id ? null : id
    setActiveStarter(next)
    setNewStarterItem('')
    if (next) setCurrent({ phrase: st.label, nonce: Date.now() })
  }

  const itemsForStarter = (id: StarterId): string[] => {
    const custom = starterItems[id] ?? []
    const defaults = DEFAULT_STARTER_ITEMS[id] ?? []
    return [...defaults, ...custom.filter((x) => !defaults.some((d) => d.toLowerCase() === x.toLowerCase()))]
  }

  const addStarterItem = (id: StarterId) => {
    const trimmed = newStarterItem.trim()
    if (!trimmed) return
    const existing = starterItems[id] ?? []
    if (existing.some((x) => x.toLowerCase() === trimmed.toLowerCase())) { setNewStarterItem(''); return }
    const next = { ...starterItems, [id]: [...existing, trimmed] }
    setStarterItems(next)
    saveStarterItems(child?.id, next)
    setNewStarterItem('')
  }

  const removeStarterItem = (id: StarterId, item: string) => {
    const next = { ...starterItems, [id]: (starterItems[id] ?? []).filter((x) => x !== item) }
    setStarterItems(next)
    saveStarterItems(child?.id, next)
  }

  const playStarterItem = (id: StarterId, item: string) => {
    const st = I_WANT_STARTERS.find((x) => x.id === id)!
    const spoken = combineStarterWithCard(st.prefix, item)
    setCurrent({ phrase: spoken, nonce: Date.now() })
    setActiveStarter(null)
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

  const shared = useSharedCards().filter((c) => c.published)
  const sharedFood = shared.filter((c) => isFoodGroup(c.category))
  // A built-in non-Food card (dog, one, a starter phrase...) saved in the library only adds media to the card that already exists; it is not a second card.
  const sharedOther = shared.filter((c) => !isFoodGroup(c.category) && !isLibraryOnlyWord(c.word))
  /** A saved card whose word is a shared Food card goes to that card's subgroup. */
  const sharedFoodWord = (text: string) => { const c = sharedFood.find((x) => x.word === text.trim().toUpperCase()); return c ? c.category as FoodGroupId : undefined }
  const pictureId = (text: string) => mainSubject(text, sex)?.pictogram ?? pictogramFor(text, sex)

  const card = (p: SavedPhrase, virtual?: { pictogram: PictogramId }) => (
          <div role="listitem" key={p.id} className="stack" style={{ gap: '.3rem' }} data-starter-food={virtual ? 'true' : undefined}>
            {allowed && !virtual && editing?.id === p.id ? (
              <div className="stack phrase-edit" data-testid="card-edit-controls" style={{ gap: '.3rem' }}>
                <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (!allowed || !isGrownUpMode()) return; await updatePhrase(p.id, editing.text); setEditing(null); refresh() }}>
                  <label>
                    <span className="sr-only">Edit phrase</span>
                    <input value={editing.text} onChange={(e) => setEditing({ id: p.id, text: e.target.value })} aria-label="Edited phrase" />
                  </label>
                  <div className="row">
                    <button type="submit" className="btn small">Save</button>
                    <button type="button" className="btn small secondary" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </form>
                <DefinitionEditor text={p.text} />
                <div className="row" style={{ gap: '.3rem' }}>
                  <button type="button" className="btn small secondary" onClick={async () => { if (!allowed || !isGrownUpMode()) return; const gone = await deletePhrase(p.id); setEditing(null); setUndo(gone?.text ?? p.text); refresh() }}>
                    Remove<span className="sr-only"> {p.text}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="phrase-box">
                  <FlipCard text={p.text} className="flip-phrase">
                  <button type="button" className="phrase-btn" data-card-word={p.text} onClick={() => (parentMode ? openEdit(p) : play(p))} style={{ width: '100%' }}>
                    <PhrasePicture text={p.text} sex={sex} fallback={virtual ? virtual.pictogram : pictureId(p.text)} />
                    <span className="phrase-label">
                      <span>{p.text}</span>
                      {subs(p.text).map((s) => <span key={s.lang} className="phrase-sub" lang={s.lang}>{s.text}</span>)}
                    </span>
                    {cheer.n > 0 && cheer.word === p.text && <CelebrationOverlay keys={wordAnimationKeys(p.text)} word={p.text} trigger={cheer.n} />}
                  </button>
                  </FlipCard>
                  {allowed && !virtual && (
                    <button type="button" className="phrase-pencil" aria-label={`Edit ${p.text}`} title="Edit this card" onClick={() => edit(() => openEdit(p))}>
                      <span aria-hidden="true">✏️</span>
                    </button>
                  )}
                </div>
                {allowed && !virtual && isSeedPhrase(p) && p.seedOf && p.text !== p.seedOf && (
                  <span className="muted small-print">Starter phrase</span>
                )}
              </>
            )}
          </div>
  )


  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{child ? greeting(child.name) : 'Talk board'}</h1>

      </div>
      {allowed && (
        <div className="row board-edit-bar" style={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="board-edit-bar">
          {parentMode ? (
            <>
              <span className="badge">✏️ Edit mode is on</span>
              <button type="button" className="btn small secondary" onClick={() => setGrownUpMode(false)}>Done editing</button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => { pending.current = null; setGateOpen(true) }}>✏️ Edit cards, pictures and signs (grown-ups)</button>
          )}
        </div>
      )}
      {current && <TripleOutput phrase={current.phrase} nonce={current.nonce} onChildResponse={() => detector.current!.onResponse()} />}
      <section className="card stack" aria-label="I want" data-testid="i-want-section" style={{ gap: '.5rem' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '.4rem' }}>
          <h2 style={{ margin: 0 }}>I want &amp; I feel</h2>
          {activeStarter && (
            <div className="row" style={{ alignItems: 'center', gap: '.4rem' }}>
              <span className="badge" data-testid="i-want-active">{I_WANT_STARTERS.find((x) => x.id === activeStarter)?.label} — tap a choice or any card below</span>
              <button type="button" className="btn small secondary" onClick={() => setActiveStarter(null)}>Clear</button>
            </div>
          )}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: '.45rem' }}>
          {I_WANT_STARTERS.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`btn small${activeStarter === st.id ? '' : ' secondary'}`}
              aria-pressed={activeStarter === st.id}
              data-testid={`i-want-${st.id}`}
              onClick={() => pickStarter(st.id)}
            >
              {st.label}…
            </button>
          ))}
        </div>
        {activeStarter && (() => {
          const st = I_WANT_STARTERS.find((x) => x.id === activeStarter)!
          const items = itemsForStarter(st.id)
          const customSet = new Set(starterItems[st.id] ?? [])
          return (
            <div className="stack" data-testid="i-want-items" style={{ gap: '.45rem', paddingTop: '.35rem', borderTop: '1px solid rgba(30,74,50,.12)' }}>
              {items.length > 0 && (
                <div className="phrase-grid" role="list" aria-label={`${st.label} flashcards`}>
                  {items.map((item) => (
                    <div key={item} role="listitem" className="stack" style={{ gap: '.25rem' }}>
                      <div className="phrase-box">
                        <FlipCard text={item} className="flip-phrase">
                          <button type="button" className="phrase-btn" data-card-word={item} onClick={() => playStarterItem(st.id, item)} style={{ width: '100%' }}>
                            <PhrasePicture text={item} sex={sex} fallback={pictureId(item)} />
                            <span className="phrase-label">
                              <span>{item}</span>
                            </span>
                          </button>
                        </FlipCard>
                        {parentMode && customSet.has(item) && (
                          <button type="button" className="phrase-pencil" aria-label={`Remove ${item}`} title={`Remove ${item}`} onClick={() => removeStarterItem(st.id, item)}>×</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {allowed && (
                <form className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); edit(() => addStarterItem(st.id)) }}>
                  <input
                    type="text"
                    value={newStarterItem}
                    onChange={(e) => setNewStarterItem(e.target.value)}
                    placeholder={st.placeholder}
                    aria-label={`Add item to ${st.label}`}
                    style={{ flex: '1 1 200px', minWidth: 0 }}
                  />
                  <button type="submit" className="btn small secondary">＋ Add to {st.label}</button>
                </form>
              )}
            </div>
          )
        })()}
      </section>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="sr-only">Saved phrases, most used first</h2>
        {allowed && <button type="button" className="btn small secondary" onClick={() => edit(() => setNewWord(true))}>＋ New word to practice</button>}
        {allowed && <button type="button" className="btn small secondary" onClick={() => edit(async () => { await resetSeedPhrases(); refresh() })}>Reset starter phrases</button>}
      </div>
      {newWord && allowed && <CustomWordDialog onClose={() => { setNewWord(false); refresh() }} />}
      {gateOpen && allowed && <GrownUpGate reason="To edit cards, pictures and signs" onCancel={() => { setGateOpen(false); pending.current = null }} onPass={() => {
        setGateOpen(false); setGrownUpMode(true)
        const fn = pending.current; pending.current = null
        fn?.()
      }} />}
      {undo && allowed && (
        <p className="notice" role="status">
          Removed “{undo}”.
          <button type="button" className="btn small" onClick={async () => { if (!allowed || !isGrownUpMode()) return; await undoDeletePhrase(); setUndo(null); refresh() }}>Undo</button>
        </p>
      )}
      <div className="phrase-grid" role="list" aria-label="Saved phrases, most used first">
        {phrases.filter((p) => !foodGroupOf(p.text) && !sharedFoodWord(p.text)).map((p) => card(p))}
        {loaded && sharedOther.filter((c) => !phrases.some((p) => p.text.trim().toUpperCase() === c.word)).map((c) => card({ id: `shared:${c.id}`, text: c.word.charAt(0) + c.word.slice(1).toLowerCase(), uses: 0, lastUsed: null, createdAt: 0 }, { pictogram: pictureId(c.word) }))}
      </div>
      <section className="food-section stack" aria-label="Food" data-testid="food-section">
        <h2 style={{ margin: 0 }}>Food</h2>
        <div className="row" role="tablist" aria-label="Food groups" style={{ flexWrap: 'wrap' }}>
          <button type="button" role="tab" aria-selected={foodTab === 'all'} className={`btn small ${foodTab === 'all' ? '' : 'secondary'}`} onClick={() => setFoodTab('all')}>All food</button>
          {FOOD_GROUPS.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={foodTab === g.id} className={`btn small ${foodTab === g.id ? '' : 'secondary'}`} data-testid={`food-tab-${g.id}`} onClick={() => setFoodTab(g.id)}>{g.label}</button>
          ))}
        </div>
        {FOOD_GROUPS.filter((g) => foodTab === 'all' || foodTab === g.id).map((g) => {
          const mine = phrases.filter((p) => (sharedFoodWord(p.text) ?? foodGroupOf(p.text)) === g.id)
          const starters = loaded ? foodItemsFor(g.id, phrases.map((p) => p.text), sharedFood) : []
          return (
            <div key={g.id} className="stack" role="group" aria-label={g.label} data-testid={`food-group-${g.id}`} style={{ gap: '.4rem' }}>
              <h3 style={{ margin: 0 }}>{g.label}</h3>
              <div className="phrase-grid" role="list" aria-label={`${g.label} cards`}>
                {mine.map((p) => card(p))}
                {starters.map((f) => card({ id: f.id, text: f.text, uses: 0, lastUsed: null, createdAt: 0 }, { pictogram: f.pictogram }))}
              </div>
            </div>
          )
        })}
      </section>
      
    </div>
  )
}

/** The phrase's own picture (a grown-up's photo) on the board button, else the usual pictogram. */
function PhrasePicture({ text, sex, fallback }: { text: string; sex: ChildSex | null; fallback: PictogramId }) {
  const plan = planOutput(text, sex)
  if (plan.picture.kind !== 'single') return <Pictogram id={fallback} size={56} label="" />
  return <PhotoOrPictogram card={{ ...plan.picture.card, pictogram: fallback, place: undefined }} size={56} decorative />
}
