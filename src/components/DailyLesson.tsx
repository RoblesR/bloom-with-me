import { useCallback, useEffect, useState } from 'react'
import { WordLoopView } from './WordLoopView'
import { TopBarTools } from './TopBar'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { listChildren } from '../lib/profile/children'
import type { ChildProfile } from '../lib/profile/types'
import { recordTracing } from '../lib/progress/tracing'
import {
  DAILY_MAX, DAILY_MIN, MASTERY_TARGET, approveNextSet, chooseNextSet, getDailyCount, getDaySet, getReadiness, loadPool, setDailyCount,
  type DaySet, type Readiness,
} from '../lib/lessons/daily'

/** The day's words, one after another. Each word: trace -> celebration (English + Spanish) -> the signer -> on to the next word by itself. */
export function DailyLesson({ onBack }: { onBack: () => void }) {
  const { child } = useCurrentChild()
  const [set, setSet] = useState<DaySet | null>(null)
  const [i, setI] = useState(0)
  const [round, setRound] = useState(0)
  useEffect(() => { let alive = true; getDaySet(child?.id).then((s) => { if (alive) { setSet(s); setI(0) } }); return () => { alive = false } }, [child?.id])
  if (!set) return <p className="muted">Getting today’s words ready…</p>
  const words = set.words
  if (i >= words.length) {
    return (
      <div className="stack" data-testid="all-done" style={{ textAlign: 'center', alignItems: 'center' }}>
        <TopBarTools><button type="button" className="btn small secondary" onClick={onBack}>Back</button></TopBarTools>
        <h1>All done for today! 🎉</h1>
        <p className="phrase-text">You practiced {words.length} words. Great job{child ? `, ${child.name}` : ''}!</p>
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
        <span className="badge" data-testid="daily-progress" aria-label={`Word ${i + 1} of ${words.length}`}>{i + 1} / {words.length}</span>
      </TopBarTools>
      <WordLoopView key={`${round}-${i}-${word}`} word={word} autoNext lessonTitle={`Today’s words · ${i + 1} of ${words.length}`}
        onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
        onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }}
        nextLabel={i + 1 < words.length ? 'Next word' : 'Finish'}
        onNext={() => setI((n) => n + 1)} />
    </div>
  )
}

/** Plan-page block: start the day's words, grown-up count stepper, and "ready for the next words" notices. */
export function DailySetPanel({ canAdjust, onStart }: { canAdjust: boolean; onStart: () => void }) {
  const { child } = useCurrentChild()
  const { parent } = useSession()
  const [set, setSet] = useState<DaySet | null>(null)
  const [count, setCount] = useState(5)
  const reload = useCallback(async () => { setCount(await getDailyCount()); setSet(await getDaySet(child?.id)) }, [child?.id])
  useEffect(() => { void reload() }, [reload])
  const change = async (n: number) => { setCount(await setDailyCount(n)); setSet(await getDaySet(child?.id)) }
  return (
    <section className="card stack" aria-label="Today’s words" data-testid="daily-panel">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Today’s words</h2>
        <button type="button" className="btn" onClick={onStart} data-testid="start-daily">Start today’s words</button>
      </div>
      <p className="phrase-text" data-testid="daily-words" style={{ margin: 0 }}>{set ? set.words.map((w) => w.toLowerCase()).join(' · ') : '…'}</p>
      {canAdjust && (
        <div className="row" role="group" aria-label="Words per day" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Words per day</span>
          <button type="button" className="btn small secondary" aria-label="Fewer words" disabled={count <= DAILY_MIN} onClick={() => change(count - 1)}>−</button>
          <strong data-testid="daily-count" aria-live="polite">{count}</strong>
          <button type="button" className="btn small secondary" aria-label="More words" disabled={count >= DAILY_MAX} onClick={() => change(count + 1)}>+</button>
          <span className="muted small-print">{DAILY_MIN} to {DAILY_MAX}</span>
        </div>
      )}
      {canAdjust && <ReadyNotices parentId={parent?.id} current={child} onChanged={reload} />}
    </section>
  )
}

/** Teacher/grown-up area: a student who traced every word of the set {MASTERY_TARGET} times is ready for the next words. */
export function ReadyNotices({ parentId, current, onChanged }: { parentId?: string; current: ChildProfile | null; onChanged?: () => void }) {
  const [rows, setRows] = useState<{ name: string; r: Readiness }[]>([])
  const [choosing, setChoosing] = useState<string | null>(null)
  const refresh = useCallback(async () => {
    const kids = parentId ? await listChildren(parentId) : []
    const all = current && !kids.some((k) => k.id === current.id) ? [current, ...kids] : kids
    setRows(await Promise.all(all.map(async (k) => ({ name: k.name, r: await getReadiness(k.id) }))))
  }, [parentId, current])
  useEffect(() => { void refresh() }, [refresh])
  const done = async () => { setChoosing(null); await refresh(); onChanged?.() }
  const ready = rows.filter((x) => x.r.ready)
  if (!ready.length) return null
  return (
    <div className="stack" data-testid="ready-notices">
      {ready.map(({ name, r }) => (
        <div key={r.childId} className="notice stack" role="status" data-testid="ready-notice">
          <p style={{ margin: 0 }}><strong>{name}</strong> is ready for the next {r.set.words.length} words ({r.set.words.map((w) => w.toLowerCase()).join(', ')} each traced {MASTERY_TARGET} times). Until you approve, {name} keeps practicing this set.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn small" onClick={async () => { await approveNextSet(r.childId === 'none' ? null : r.childId); await done() }}>Approve next {r.set.words.length}</button>
            <button type="button" className="btn small secondary" onClick={() => setChoosing(r.childId)}>Choose the words</button>
          </div>
          {choosing === r.childId && <ChooseWords childId={r.childId === 'none' ? null : r.childId} onSaved={done} onCancel={() => setChoosing(null)} />}
        </div>
      ))}
    </div>
  )
}

function ChooseWords({ childId, onSaved, onCancel }: { childId: string | null; onSaved: () => void; onCancel: () => void }) {
  const [pool, setPool] = useState<string[]>([])
  const [max, setMax] = useState(5)
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => { void loadPool().then(setPool); void getDailyCount().then(setMax) }, [])
  const toggle = (w: string) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < max ? [...p, w] : p))
  return (
    <div className="stack" data-testid="choose-words">
      <p style={{ margin: 0 }}>Pick up to {max} words ({picked.length} chosen):</p>
      <div className="row" style={{ flexWrap: 'wrap' }} role="group" aria-label="Next words">
        {pool.map((w) => (
          <button key={w} type="button" className={`btn small ${picked.includes(w) ? '' : 'secondary'}`} aria-pressed={picked.includes(w)} onClick={() => toggle(w)}>{w.toLowerCase()}</button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn small" disabled={!picked.length} onClick={async () => { await chooseNextSet(childId, picked); onSaved() }}>Use these words</button>
        <button type="button" className="btn small secondary" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
