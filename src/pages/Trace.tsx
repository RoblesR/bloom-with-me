import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TopBarTools } from '../components/TopBar'
import { WordLoopView } from '../components/WordLoopView'
import { loadSettings } from '../lib/settings'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { recordTracing } from '../lib/progress/tracing'
import { getDaySet } from '../lib/lessons/daily'
import { useProduceWords } from '../lib/lessons/produce'
import { ZOO_ANIMALS, ZOO_ANIMAL_WORDS, ZOO_GROUPS } from '../lib/lessons/zooAnimals'
import { FOOD_ITEMS } from '../lib/board/foodGroups'
import { FARM_ANIMAL_WORDS } from '../lib/lessons/farmAnimals'
import { CustomWordListEditor } from '../components/CustomWordListEditor'
import { combinedWords, nextInSequence, usePracticeList } from '../lib/lessons/customWordList'
import { getTodaysAssignment } from '../lib/lessons/weeklyAssignments'
import { ABC_PAIRS, isAbcPair } from '../lib/lessons/abc'
import { abcLetterOf } from '../lib/lessons/abcRows'
import { AbcRowLesson } from '../components/AbcRowLesson'

export const TRACE_WORDS = ['APPLE', 'WATER', 'MOM', 'DAD', 'DOG', 'CAT', 'HELP', 'YES', 'NO', 'PLAY']

/** Foods, drinks and treats with built-in cards, offered in the Trace & sign picker under Foods & Drinks. */
export const TRACE_FOOD_WORDS = [...new Set(FOOD_ITEMS.filter((f) => f.group === 'fast' || f.group === 'home' || f.group === 'candy').map((f) => f.text.toUpperCase()))]

/**
 * The word that follows `word` on the Trace screen: the next one in today's set when the word is part of it
 * (e.g. banana in today's fruits), otherwise the next one in the picker list, otherwise the next fruit or vegetable. A custom word, or the last word of
 * the list, has no next word (the finished screen stays).
 */
export function nextTraceWord(word: string, daySet: readonly string[] = [], produce: readonly string[] = [], zoo: readonly string[] = [], foods: readonly string[] = [], farm: readonly string[] = []): string | null {
  const seq = [daySet, TRACE_WORDS, produce, foods, zoo, ABC_PAIRS, farm].find((s) => s.includes(word))
  if (!seq) return null
  return seq[seq.indexOf(word) + 1] ?? null
}

/**
 * Trace & sign. Every word runs the shared WordLoop: trace each letter -> fingerspell the
 * whole word -> "You just spelled apple, great job!" -> the word's sign -> the word spoken ->
 * on to the next word by itself (no tap; a Skip button is always there).
 */
/** After the ABC rows: the next non-letter item of the practice list after `word`, if the list is running; otherwise none. */
export function abcNext(word: string, sequence: readonly string[] | null): string | null {
  if (!sequence) return null
  const at = sequence.indexOf(word)
  if (at < 0) return null
  for (let i = at + 1; i < sequence.length; i++) if (!abcLetterOf(sequence[i])) return sequence[i]
  return null
}

export function Trace() {
  const { parent } = useSession()
  const { child } = useCurrentChild()
  const settings = useMemo(loadSettings, [])
  const [params] = useSearchParams()
  const [word, setWord] = useState(() => { const raw = (params.get('word') ?? '').trim(); if (isAbcPair(raw) || /^[A-Za-z]$/.test(raw)) return raw; const w = raw.toUpperCase().replace(/\s+/g, ' '); return /^[A-Z ]{1,24}$/.test(w) ? w : 'APPLE' })
  const [custom, setCustom] = useState('')
  const [daySet, setDaySet] = useState<string[]>([])
  useEffect(() => { let alive = true; getDaySet(child?.id).then((d) => { if (alive) setDaySet(d.words) }).catch(() => {}); return () => { alive = false } }, [child?.id])
  const produce = useProduceWords()
  const produceList = produce.map((p) => p.word)
  const extra = produce
  // Each word once in the picker: a starter word that is also in a section (DOG, CAT in Animals) is listed in that section only.
  const sectionWords = new Set([...produce.map((p) => p.word), ...ZOO_ANIMAL_WORDS, ...TRACE_FOOD_WORDS, ...FARM_ANIMAL_WORDS])
  const starterOnly = TRACE_WORDS.filter((w) => !sectionWords.has(w))
  // Parent Practice List: when it is running, step through the parent's own words (or the teacher's words + the parent's extras).
  const { list: mine, save: saveMine } = usePracticeList(child?.id)
  const [editor, setEditor] = useState(false)
  const [teacherItems, setTeacherItems] = useState<{ kind: string; value: string }[]>([])
  useEffect(() => { let alive = true; getTodaysAssignment(new Date()).then((t) => { if (alive) setTeacherItems(t.items) }).catch(() => {}); return () => { alive = false } }, [])
  const combined = useMemo(() => combinedWords(teacherItems, mine.words), [teacherItems, mine.words])
  const listMode = mine.mode === 'combined' && combinedWords(teacherItems, []).length ? 'combined' : mine.mode === 'off' ? 'off' : (mine.words.length ? 'mine' : 'off')
  const sequence = listMode === 'combined' ? combined : listMode === 'mine' ? mine.words : []
  const listIndex = sequence.indexOf(word)
  const plainNext = listMode !== 'off' && listIndex >= 0 ? nextInSequence(sequence, word) : nextTraceWord(word, daySet, produceList, ZOO_ANIMAL_WORDS, TRACE_FOOD_WORDS, FARM_ANIMAL_WORDS)
  const abc = !!abcLetterOf(word)
  const next = abc ? abcNext(word, listMode !== 'off' && listIndex >= 0 ? sequence : null) : plainNext
  const shownWord = (w: string) => (isAbcPair(w) ? w : settings.traceCase === 'lower' ? w.toLowerCase() : w)
  const inPicker = (w: string) => starterOnly.includes(w) || extra.some((p) => p.word === w) || ZOO_ANIMAL_WORDS.includes(w) || TRACE_FOOD_WORDS.includes(w) || FARM_ANIMAL_WORDS.includes(w) || isAbcPair(w)

  return (
    <div className="stack">
      <TopBarTools>
        <label className="row" style={{ flexDirection: 'row' }}>
          <span>Word</span>
          <select value={inPicker(word) ? word : ''} onChange={(e) => e.target.value && setWord(e.target.value)} aria-label="Pick a word">
            {!inPicker(word) && <option value="">{shownWord(word)}</option>}
            {starterOnly.map((w) => <option key={w} value={w}>{shownWord(w)}</option>)}
            {(['fruits', 'vegetables'] as const).map((g) => extra.some((p) => p.group === g) && (
              <optgroup key={g} label={g === 'fruits' ? 'Fruits' : 'Vegetables'}>
                {extra.filter((p) => p.group === g).map((p) => <option key={p.word} value={p.word}>{shownWord(p.word)}</option>)}
              </optgroup>
            ))}
            <optgroup label="Foods & Drinks">
              {TRACE_FOOD_WORDS.map((w) => <option key={w} value={w}>{shownWord(w)}</option>)}
            </optgroup>
            {ZOO_GROUPS.map((g) => (
              <optgroup key={g.id} label={g.label}>
                {ZOO_ANIMALS.filter((a) => a.group === g.id).map((a) => <option key={a.word} value={a.word}>{shownWord(a.word)}</option>)}
              </optgroup>
            ))}
            <optgroup label="Farm Animals">
              {FARM_ANIMAL_WORDS.map((w) => <option key={w} value={w}>{shownWord(w)}</option>)}
            </optgroup>
            <optgroup label="Alphabet (Aa–Zz)">
              {ABC_PAIRS.map((p) => <option key={p} value={p}>{p}</option>)}
            </optgroup>
          </select>
        </label>
        <button type="button" className="btn small" onClick={() => setEditor(true)} data-testid="open-practice-list">
          {mine.words.length ? '📝 My practice list' : '📝 Pick my words'}
        </button>
        {listMode !== 'off' && (
          <span className="row" style={{ flexDirection: 'row', alignItems: 'center', gap: '.3rem' }}>
            <span className="badge" data-testid="practice-list-badge">
              {listMode === 'combined' ? 'Teacher + my extras' : 'My list'}{listIndex >= 0 ? ` (${listIndex + 1}/${sequence.length})` : ''}
            </span>
            {listIndex < 0 && sequence.length > 0 && <button type="button" className="btn small secondary" onClick={() => setWord(sequence[0])}>Start my list</button>}
            <button type="button" className="btn small secondary" onClick={() => saveMine({ words: mine.words, mode: 'off' })} aria-label="Stop practicing my list">Stop my list</button>
          </span>
        )}
        <form className="row" onSubmit={(e) => { e.preventDefault(); const w = isAbcPair(custom.trim()) ? custom.trim() : custom.toUpperCase().replace(/[^A-Z]/g, ''); if (w) setWord(w) }}>
          <label><span className="sr-only">Your own word</span><input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Your own word" size={12} /></label>
          <button className="btn small" type="submit">Use word</button>
        </form>
        {parent && <Link className="btn small secondary" to="/settings">Tracing settings</Link>}
      </TopBarTools>
      <h1 className="sr-only">Trace and sign</h1>
      {editor && <CustomWordListEditor teacherItems={teacherItems} onClose={() => setEditor(false)}
        onPractice={(words) => { setEditor(false); if (words.length) setWord(words[0]) }} />}
      {abc ? (
        <AbcRowLesson key={word} start={word} backTo="/" title="ABC letters"
          onLetterDone={(l) => { void recordTracing(child?.id, 'letter', l); void recordTracing(child?.id, 'word', l + l) }}
          onNext={next ? () => setWord(next) : undefined} nextLabel="Next word" />
      ) : (
      <WordLoopView key={word} word={word} backTo="/" autoNext praiseFirst={false}
        onNext={next ? () => setWord(next) : undefined} nextLabel="Next word"
        onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
        onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }} />
      )}
    </div>
  )
}
