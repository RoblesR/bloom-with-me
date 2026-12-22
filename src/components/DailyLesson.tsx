import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { WordLoopView } from './WordLoopView'
import { AbcRowLesson } from './AbcRowLesson'
import { abcLetterOf } from '../lib/lessons/abcRows'
import { WordTraceLine } from './WordTraceLine'
import { InkRegion } from './InkRegion'
import { letterHold } from '../lib/wordloop/wordLoop'
import { TopBarTools } from './TopBar'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { listChildren } from '../lib/profile/children'
import type { ChildProfile } from '../lib/profile/types'
import { recordTracing } from '../lib/progress/tracing'
import {
  DAILY_MAX, DAILY_MIN, MASTERY_TARGET, itemLabel, type Subject, approveNextSet, chooseNextSet, getDailyCount, getDaySet, getReadiness, loadPool, setDailyCount,
  type DaySet, type Readiness,
} from '../lib/lessons/daily'
import { NumberPicture } from './NumberPicture'
import { NUMBERS_MAX, NUMBERS_START, getNumbersMax, numberOfWord, setNumbersMax } from '../lib/lessons/numbers'

const nouns = (subject: Subject) => (subject === 'numbers' ? 'numbers' : subject === 'abc' ? 'letter pairs' : 'words')
const noun1 = (subject: Subject) => (subject === 'numbers' ? 'Number' : subject === 'abc' ? 'Pair' : 'Word')

/** The day's words, one after another. Each word: trace -> celebration (English + Spanish) -> the signer -> on to the next word by itself. */
export function DailyLesson({ onBack, subject = 'words' }: { onBack: () => void; subject?: Subject }) {
  const { child } = useCurrentChild()
  const [set, setSet] = useState<DaySet | null>(null)
  const [i, setI] = useState(0)
  const [round, setRound] = useState(0)
  const abcLetters = useMemo(() => [...new Set((set?.words ?? []).map((w) => abcLetterOf(w) ?? w))], [set])
  const abcCount = set?.words.length ?? 0
  const finishAbc = useCallback(() => { setI(abcCount) }, [abcCount])
  useEffect(() => { let alive = true; getDaySet(child?.id, new Date(), subject).then((s) => { if (alive) { setSet(s); setI(0) } }); return () => { alive = false } }, [child?.id, subject])
  if (!set) return <p className="muted">Getting today’s {nouns(subject)} ready…</p>
  const words = set.words
  if (i >= words.length) {
    return (
      <div className="stack" data-testid="all-done" style={{ textAlign: 'center', alignItems: 'center' }}>
        <TopBarTools><button type="button" className="btn small secondary" onClick={onBack}>Back</button></TopBarTools>
        <h1>All done for today! 🎉</h1>
        <p className="phrase-text">You practiced {words.length} {nouns(subject)}. Great job{child ? `, ${child.name}` : ''}!</p>
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => { setI(0); setRound((r) => r + 1) }}>Practice again</button>
          <button type="button" className="btn secondary" onClick={onBack}>Back</button>
        </div>
      </div>
    )
  }
  const word = words[i]
  return (
    <div className="stack">
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onBack}>Back</button>
        <span className="badge" data-testid="daily-progress" aria-label={`${noun1(subject)} ${i + 1} of ${words.length}`}>{i + 1} / {words.length}</span>
      </TopBarTools>
      {subject === 'abc' ? (
        <AbcRowLesson key={`${round}-abc`} letters={abcLetters} title={`Today’s letters`}
          onLetterDone={(l) => { void recordTracing(child?.id, 'letter', l); void recordTracing(child?.id, 'word', l + l) }}
          onAllDone={finishAbc}
          onNext={finishAbc} nextLabel="Finish" />
      ) : (
        <WordLoopView key={`${round}-${i}-${word}`} word={word} autoNext lessonTitle={`Today’s ${nouns(subject)} · ${i + 1} of ${words.length}`}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }}
          nextLabel={i + 1 < words.length ? (subject === 'numbers' ? 'Next number' : 'Next word') : 'Finish'}
          onNext={() => setI((n) => n + 1)} />
      )}
    </div>
  )
}

/**
 * One ABC pair: trace the capital, then the lowercase letter, on one handwriting line (numbered strokes, start arrows, "try again").
 * Each finished letter stays on screen LETTER_HOLD_MS (3 seconds) before the next letter, and the finished pair stays 3 seconds before
 * the next pair. Skip moves on at once.
 */
export function AbcPair({ pair, title, onLetter, onDone, onNext, holdMs = letterHold.ms }: {
  pair: string; title: string; onLetter?: (letter: string) => void; onDone?: () => void; onNext: () => void; holdMs?: number
}) {
  const letters = useMemo(() => pair.split(''), [pair])
  const [index, setIndex] = useState(0)
  const [holding, setHolding] = useState(false)
  const [retry, setRetry] = useState(0)
  const timer = useRef<number | undefined>(undefined)
  const nextRef = useRef(onNext)
  nextRef.current = onNext
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const finished = () => {
    if (holding) return
    const at = index
    onLetter?.(letters[at])
    const last = at + 1 >= letters.length
    setHolding(true)
    if (last) { setIndex(letters.length); onDone?.() }
    timer.current = window.setTimeout(() => {
      setHolding(false)
      if (last) nextRef.current()
      else setIndex(at + 1)
    }, holdMs)
  }
  const all = index >= letters.length
  return (
    <div className="wordloop" data-phase={all ? 'done' : 'trace'} data-testid="abc-pair">
      <div className="trace-section">
        <div className="trace-section-bar">
          <p className="lesson-title">{title}</p>
          <p className="trace-label" data-testid="abc-label">{all ? `Great job writing ${letters.join(' ')}!` : `Trace the letters: ${letters.join(' ')}`}</p>
          {!all && <p className="muted small-print">Letter {letters[index]}, {index + 1} of {letters.length}. Start at the gold dot and follow the arrow.</p>}
          {!all && (
            <button type="button" className="btn retry-letter" disabled={holding} onClick={() => setRetry((n) => n + 1)}
              aria-label={`Try the letter ${letters[index]} again`}>↺ Try this letter again</button>
          )}
          <button type="button" className="btn small skip-next" data-testid="skip-next" onClick={() => { window.clearTimeout(timer.current); onNext() }}>Skip →</button>
        </div>
        <InkRegion label={`Tracing area for ${letters.join(' ')}`}>
          <WordTraceLine word={pair} letters={letters} index={index} resetSignal={retry} onComplete={finished} />
        </InkRegion>
      </div>
    </div>
  )
}

/** Plan-page block: start the day's words, grown-up count stepper, and "ready for the next words" notices. */
export function DailySetPanel({ canAdjust, onStart, subject = 'words' }: { canAdjust: boolean; onStart: () => void; subject?: Subject }) {
  const sfx = subject === 'words' ? '' : `-${subject}`
  const noun = nouns(subject)
  const { child } = useCurrentChild()
  const { parent } = useSession()
  const [set, setSet] = useState<DaySet | null>(null)
  const [count, setCount] = useState(5)
  const [top, setTop] = useState(NUMBERS_START)
  const reload = useCallback(async () => { setCount(await getDailyCount()); setTop(await getNumbersMax()); setSet(await getDaySet(child?.id, new Date(), subject)) }, [child?.id, subject])
  useEffect(() => { void reload() }, [reload])
  const change = async (n: number) => { setCount(await setDailyCount(n)); setSet(await getDaySet(child?.id, new Date(), subject)) }
  const changeTop = async (n: number) => { setTop(await setNumbersMax(n)); setSet(await getDaySet(child?.id, new Date(), subject)) }
  return (
    <section className="card stack" aria-label={`Today’s ${noun}`} data-testid={`daily-panel${sfx}`}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{subject === 'numbers' ? 'Numbers & Counting' : subject === 'abc' ? 'ABC writing' : 'Today’s words'}</h2>
        <button type="button" className="btn" onClick={onStart} data-testid={`start-daily${sfx}`}>Start today’s {noun}</button>
      </div>
      <p className="phrase-text" data-testid={`daily-words${sfx}`} style={{ margin: 0 }}>{set ? set.words.map((w) => itemLabel(subject, w)).join(' · ') : '…'}</p>
      {subject === 'numbers' && set && <NumberDots words={set.words} />}
      {canAdjust && (
        <div className="row" role="group" aria-label={`${subject === 'numbers' ? 'Numbers' : subject === 'abc' ? 'Pairs' : 'Words'} per day`} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{subject === 'numbers' ? 'Numbers' : subject === 'abc' ? 'Pairs' : 'Words'} per day</span>
          <button type="button" className="btn small secondary" aria-label="Fewer words" disabled={count <= DAILY_MIN} onClick={() => change(count - 1)}>−</button>
          <strong data-testid={`daily-count${sfx}`} aria-live="polite">{count}</strong>
          <button type="button" className="btn small secondary" aria-label="More words" disabled={count >= DAILY_MAX} onClick={() => change(count + 1)}>+</button>
          <span className="muted small-print">{DAILY_MIN} to {DAILY_MAX}</span>
        </div>
      )}
      {canAdjust && subject === 'numbers' && (
        <div className="row" role="group" aria-label="Count up to" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Count up to</span>
          <button type="button" className="btn small secondary" aria-label="Lower top number" disabled={top <= NUMBERS_START} onClick={() => changeTop(top - 1)}>−</button>
          <strong data-testid="numbers-max" aria-live="polite">{top}</strong>
          <button type="button" className="btn small secondary" aria-label="Higher top number" disabled={top >= NUMBERS_MAX} onClick={() => changeTop(top + 1)}>+</button>
          <span className="muted small-print">{NUMBERS_START} to {NUMBERS_MAX}</span>
        </div>
      )}
      {canAdjust && <ReadyNotices parentId={parent?.id} current={child} onChanged={reload} subject={subject} />}
    </section>
  )
}

/** Teacher/grown-up area: a student who traced every word of the set {MASTERY_TARGET} times is ready for the next words. */
export function ReadyNotices({ parentId, current, onChanged, subject = 'words' }: { parentId?: string; current: ChildProfile | null; onChanged?: () => void; subject?: Subject }) {
  const [rows, setRows] = useState<{ name: string; r: Readiness }[]>([])
  const [choosing, setChoosing] = useState<string | null>(null)
  const refresh = useCallback(async () => {
    const kids = parentId ? await listChildren(parentId) : []
    const all = current && !kids.some((k) => k.id === current.id) ? [current, ...kids] : kids
    setRows(await Promise.all(all.map(async (k) => ({ name: k.name, r: await getReadiness(k.id, subject) }))))
  }, [parentId, current, subject])
  useEffect(() => { void refresh() }, [refresh])
  const done = async () => { setChoosing(null); await refresh(); onChanged?.() }
  const ready = rows.filter((x) => x.r.ready)
  if (!ready.length) return null
  return (
    <div className="stack" data-testid="ready-notices">
      {ready.map(({ name, r }) => (
        <div key={r.childId} className="notice stack" role="status" data-testid="ready-notice">
          <p style={{ margin: 0 }}><strong>{name}</strong> is ready for the next {r.set.words.length} {nouns(subject)} ({r.set.words.map((w) => itemLabel(subject, w)).join(', ')} each traced {MASTERY_TARGET} times). Until you approve, {name} keeps practicing this set.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn small" onClick={async () => { await approveNextSet(r.childId === 'none' ? null : r.childId, new Date(), subject); await done() }}>Approve next {r.set.words.length}</button>
            <button type="button" className="btn small secondary" onClick={() => setChoosing(r.childId)}>Choose the {nouns(subject)}</button>
          </div>
          {choosing === r.childId && <ChooseWords subject={subject} childId={r.childId === 'none' ? null : r.childId} onSaved={done} onCancel={() => setChoosing(null)} />}
        </div>
      ))}
    </div>
  )
}

function ChooseWords({ childId, onSaved, onCancel, subject = 'words' }: { subject?: Subject; childId: string | null; onSaved: () => void; onCancel: () => void }) {
  const [pool, setPool] = useState<string[]>([])
  const [max, setMax] = useState(5)
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => { void loadPool(subject).then(setPool); void getDailyCount().then(setMax) }, [subject])
  const toggle = (w: string) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < max ? [...p, w] : p))
  return (
    <div className="stack" data-testid="choose-words">
      <p style={{ margin: 0 }}>Pick up to {max} {nouns(subject)} ({picked.length} chosen):</p>
      <div className="row" style={{ flexWrap: 'wrap' }} role="group" aria-label="Next words">
        {pool.map((w) => (
          <button key={w} type="button" className={`btn small ${picked.includes(w) ? '' : 'secondary'}`} aria-pressed={picked.includes(w)} onClick={() => toggle(w)}>{itemLabel(subject, w)}</button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn small" disabled={!picked.length} onClick={async () => { await chooseNextSet(childId, picked, new Date(), subject); onSaved() }}>Use these words</button>
        <button type="button" className="btn small secondary" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

/** A small dots preview of today's numbers on the plan page. */
function NumberDots({ words }: { words: string[] }) {
  return (
    <div className="row" aria-hidden="true" style={{ flexWrap: 'wrap', gap: 12 }}>
      {words.map((w) => { const n = numberOfWord(w); return n ? <NumberPicture key={w} n={n} size={64} /> : null })}
    </div>
  )
}
