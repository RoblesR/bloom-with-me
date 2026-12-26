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
import { foodGroupOf, foodItemsFor, isFoodGroup, type FoodGroupId } from '../lib/board/foodGroups'
import { DEFAULT_STARTER_ITEMS, EAT_GROUPS, I_WANT_STARTERS, cardKey, combineStarterWithCard, displayCardTitle, sectionForCard, type StarterId } from '../lib/board/starters'
import { useSharedCards } from '../lib/shared/sharedCards'
import { useBoardNavigation } from '../lib/board/useBoardNavigation'
import { StarterIcon } from '../components/StarterIcon'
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
import { deletePhrase, isRetiredCarSeed, isSeedPhrase, listPhrases, onPhrasesChange, rankPhrases, recordUse, undoDeletePhrase, updatePhrase, type SavedPhrase } from '../lib/phrases/phrases'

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
  /** The open section comes from the URL, so Back returns to the starter picker. */
  const [starterItems, setStarterItems] = useState<Record<string, string[]>>(() => loadStarterItems(child?.id))
  const [newStarterItem, setNewStarterItem] = useState('')
  const { activeStarter, openSection, backToPicker } = useBoardNavigation(() => {
    setNewStarterItem('')
    setFoodTab('all')
    setEditing(null)
  })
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
    // A card is only ever joined with the starter of the section it lives in, never with some other open starter.
    const section = sectionOf(p.text)
    const sectionObj = section ? I_WANT_STARTERS.find((x) => x.id === section) : null
    const spoken = sectionObj ? combineStarterWithCard(sectionObj.prefix, displayCardTitle(p.text)) : p.text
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
    openSection(id)
    setNewStarterItem('')
    setCurrent({ phrase: st.label, nonce: Date.now() })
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
    backToPicker()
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
  /** Section of a saved/shared card, using a shared Food category when the card has one. */
  const sectionOf = (text: string): StarterId | null => sectionForCard(text, sharedFoodWord(text))

  type SectionCard = { key: string; text: string; saved?: SavedPhrase; custom?: boolean; pictogram?: PictogramId; group?: FoodGroupId | null }
  /** Every card that lives in one section: its built-in cards, saved/shared cards that belong there, and the grown-up's additions to it. */
  const cardsForStarter = (id: StarterId): SectionCard[] => {
    const out: SectionCard[] = []
    const seen = new Set<string>()
    const push = (c: SectionCard) => {
      const k = cardKey(c.text)
      if (!k || seen.has(k)) return
      seen.add(k)
      out.push({ ...c, text: displayCardTitle(c.text) })
    }
    for (const d of DEFAULT_STARTER_ITEMS[id] ?? []) push({ key: `default:${id}:${d}`, text: d })
    const isDrinkCard = (text: string, pictogram?: PictogramId) => pictogram === 'drink' || sectionForCard(text) === 'drink'
    if (id === 'eat' || id === 'drink') {
      for (const p of phrases) if (sectionOf(p.text) === id) push({ key: p.id, text: p.text, saved: p, group: sharedFoodWord(p.text) ?? foodGroupOf(p.text) })
      if (loaded) for (const g of EAT_GROUPS) for (const f of foodItemsFor(g.id, phrases.map((p) => p.text), sharedFood)) {
        if ((id === 'drink') === isDrinkCard(f.text, f.pictogram)) push({ key: f.id, text: f.text, pictogram: f.pictogram, group: f.group })
      }
    } else {
      for (const p of phrases) if (sectionOf(p.text) === id && !(id === 'want' && isRetiredCarSeed(p))) push({ key: p.id, text: p.text, saved: p })
      if (loaded) for (const c of sharedOther) {
        const text = c.word.charAt(0) + c.word.slice(1).toLowerCase()
        // Car is no longer a built-in "I want" card. A grown-up's own saved Car card is still kept.
        if (id === 'want' && cardKey(c.word) === 'car') continue
        if (sectionForCard(c.word) === id && !phrases.some((p) => cardKey(p.text) === cardKey(c.word))) push({ key: `shared:${c.id}`, text, pictogram: pictureId(c.word) })
      }
    }
    for (const x of starterItems[id] ?? []) push({ key: `custom:${id}:${x}`, text: x, custom: true })
    return out
  }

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
        <div className="talk-board-heading">
          {activeStarter && (
            <button type="button" className="btn small secondary talk-board-back" data-testid="talk-board-back"
              aria-label="Back to Talk board choices" onClick={backToPicker}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M19 12H5m7-7-7 7 7 7" />
              </svg>
              Back
            </button>
          )}
          <h2 style={{ margin: 0 }}>{activeStarter ? 'I want & I feel' : 'Pick what you want to say'}</h2>
          {activeStarter && (
            <div className="row" style={{ alignItems: 'center', gap: '.4rem' }}>
              <span className="badge" data-testid="i-want-active">{I_WANT_STARTERS.find((x) => x.id === activeStarter)?.label} — tap a card below</span>
            </div>
          )}
        </div>
        <div className={activeStarter ? 'talk-starters compact' : 'talk-starters'} role="group" aria-label="Talk board choices" data-testid="talk-board-picker">
          {I_WANT_STARTERS.map((st) => (
            <button
              key={st.id}
              type="button"
              className={'btn small talk-starter' + (activeStarter === st.id ? '' : ' secondary')}
              aria-pressed={activeStarter === st.id}
              data-testid={'i-want-' + st.id}
              onClick={() => pickStarter(st.id)}
            >
              <StarterIcon id={st.id} />
              <span>{st.label}…</span>
            </button>
          ))}
        </div>
        {activeStarter && (() => {
          const st = I_WANT_STARTERS.find((x) => x.id === activeStarter)!
          const items = cardsForStarter(st.id)
          const tile = (c: SectionCard) => {
            if (c.saved) return card(c.saved)
            if (c.key.startsWith('shared:') || c.key.startsWith('food:')) {
              return card({ id: c.key, text: c.text, uses: 0, lastUsed: null, createdAt: 0 }, { pictogram: c.pictogram ?? pictureId(c.text) })
            }
            return (
              <div key={c.key} role="listitem" className="stack" style={{ gap: '.25rem' }}>
                <div className="phrase-box">
                  <FlipCard text={c.text} className="flip-phrase">
                    <button type="button" className="phrase-btn" data-card-word={c.text} onClick={() => playStarterItem(st.id, c.text)} style={{ width: '100%' }}>
                      <PhrasePicture text={c.text} sex={sex} fallback={pictureId(c.text)} />
                      <span className="phrase-label">
                        <span>{c.text}</span>
                        {subs(c.text).map((x) => <span key={x.lang} className="phrase-sub" lang={x.lang}>{x.text}</span>)}
                      </span>
                    </button>
                  </FlipCard>
                  {parentMode && c.custom && (
                    <button type="button" className="phrase-pencil" aria-label={`Remove ${c.text}`} title={`Remove ${c.text}`} onClick={() => removeStarterItem(st.id, c.text)}>×</button>
                  )}
                </div>
              </div>
            )
          }
          const grid = (list: SectionCard[], label: string) => (
            <div className="phrase-grid" role="list" aria-label={label}>
              {list.map(tile)}
            </div>
          )
          return (
            <div className="stack" data-testid="i-want-items" data-section={st.id} style={{ gap: '.45rem', paddingTop: '.35rem', borderTop: '1px solid rgba(30,74,50,.12)' }}>
              {st.id === 'eat' ? (
                <div className="food-section stack" aria-label="Food" data-testid="food-section">
                  <div className="row" role="tablist" aria-label="Food groups" style={{ flexWrap: 'wrap' }}>
                    <button type="button" role="tab" aria-selected={foodTab === 'all'} className={`btn small ${foodTab === 'all' ? '' : 'secondary'}`} onClick={() => setFoodTab('all')}>All food</button>
                    {EAT_GROUPS.map((g) => (
                      <button key={g.id} type="button" role="tab" aria-selected={foodTab === g.id} className={`btn small ${foodTab === g.id ? '' : 'secondary'}`} data-testid={`food-tab-${g.id}`} onClick={() => setFoodTab(g.id)}>{g.label}</button>
                    ))}
                  </div>
                  {EAT_GROUPS.filter((g) => foodTab === 'all' || foodTab === g.id).map((g) => {
                    const list = items.filter((c) => (c.group ?? foodGroupOf(c.text)) === g.id)
                    if (list.length === 0) return null
                    return (
                      <div key={g.id} className="stack" role="group" aria-label={g.label} data-testid={`food-group-${g.id}`} style={{ gap: '.4rem' }}>
                        <h3 style={{ margin: 0 }}>{g.label}</h3>
                        {grid(list, `${g.label} cards`)}
                      </div>
                    )
                  })}
                  {(() => {
                    const rest = items.filter((c) => !EAT_GROUPS.some((g) => g.id === (c.group ?? foodGroupOf(c.text))))
                    return rest.length > 0 && foodTab === 'all' ? grid(rest, 'I want to eat flashcards') : null
                  })()}
                </div>
              ) : items.length > 0 ? grid(items, `${st.label} flashcards`) : (
                <p className="muted small-print" data-testid="i-want-empty">{allowed ? `No cards yet. Add one to ${st.label}.` : 'No cards yet.'}</p>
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
      {(() => {
        const more = phrases.filter((p) => !sectionOf(p.text))
        const sharedMore = loaded ? sharedOther.filter((c) => !sectionForCard(c.word) && !phrases.some((p) => p.text.trim().toUpperCase() === c.word)) : []
        if (more.length === 0 && sharedMore.length === 0) return null
        return (
          <section className="stack" aria-label="More cards" data-testid="more-cards" style={{ gap: '.4rem' }}>
            <h2 style={{ margin: 0 }}>More cards</h2>
            <div className="phrase-grid" role="list" aria-label="Saved phrases, most used first">
              {more.map((p) => card(p))}
              {sharedMore.map((c) => card({ id: `shared:${c.id}`, text: c.word.charAt(0) + c.word.slice(1).toLowerCase(), uses: 0, lastUsed: null, createdAt: 0 }, { pictogram: pictureId(c.word) }))}
            </div>
          </section>
        )
      })()}
      
    </div>
  )
}

/** The phrase's own picture (a grown-up's photo) on the board button, else the usual pictogram. */
function PhrasePicture({ text, sex, fallback }: { text: string; sex: ChildSex | null; fallback: PictogramId }) {
  const plan = planOutput(text, sex)
  if (plan.picture.kind !== 'single') return <Pictogram id={fallback} size={56} label="" />
  return <PhotoOrPictogram card={{ ...plan.picture.card, pictogram: fallback, place: undefined }} size={56} decorative />
}
