import { useCallback, useEffect, useState } from 'react'
import { TopBarTools } from './TopBar'
import { WordLoopView } from './WordLoopView'
import { AbcRowLesson } from './AbcRowLesson'
import { abcLetterOf } from '../lib/lessons/abcRows'
import { GrownUpGate } from './GrownUpGate'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { recordTracing } from '../lib/progress/tracing'
import { itemLabel, loadPool, SUBJECTS, type Subject } from '../lib/lessons/daily'
import { cleanWord } from '../lib/lessons/customWords'
import { numberOfWord } from '../lib/lessons/numbers'
import { parseAssignmentText } from '../lib/lessons/assignmentText'
import {
  addItem, addWeeks, clearFamilyAssignments, copyToWeek, DAYS, daysFor, dayIdOf, getTodaysAssignment, getWeeklyAssignments,
  hasAnyItems, itemsForDay, mondayOf, saveFamilyAssignments, saveSchoolAssignments, scheduleLabel, setDayItems, setSameForWeek,
  weekLabel, type AssignmentItem, type DayId, type PlanSource, type WeeklyAssignments,
} from '../lib/lessons/weeklyAssignments'

const label = (it: AssignmentItem) => itemLabel(it.kind, it.value)
const kindName = (k: Subject) => SUBJECTS.find((s) => s.id === k)?.label ?? k
const dayName = (d: DayId) => DAYS.find((x) => x.id === d)?.label ?? d

/** An ABC letter: kind 'abc', or a pair like "Aa" saved as a word (My child's word list). */
const isAbcItem = (x: AssignmentItem) => x.kind === 'abc' || !!abcLetterOf(x.value)

/** Practice a list of assignment items one after another, using the same practice screens as the daily sets. */
export function AssignmentPractice({ items, title, onBack }: { items: AssignmentItem[]; title: string; onBack: () => void }) {
  const { child } = useCurrentChild()
  const [i, setI] = useState(0)
  const [round, setRound] = useState(0)
  if (!items.length || i >= items.length) {
    return (
      <div className="stack" data-testid="assignment-done" style={{ textAlign: 'center', alignItems: 'center' }}>
        <TopBarTools><button type="button" className="btn small secondary" onClick={onBack}>Back</button></TopBarTools>
        <h1>{items.length ? 'All done! 🎉' : 'Nothing assigned yet'}</h1>
        {items.length > 0 && <p className="phrase-text">You practiced {items.length}. Great job{child ? `, ${child.name}` : ''}!</p>}
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {items.length > 0 && <button type="button" className="btn" onClick={() => { setI(0); setRound((r) => r + 1) }}>Practice again</button>}
          <button type="button" className="btn secondary" onClick={onBack}>Back</button>
        </div>
      </div>
    )
  }
  const it = items[i]
  const progress = `${title} · ${i + 1} of ${items.length}`
  return (
    <div className="stack">
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onBack}>Back</button>
        <span className="badge" data-testid="assignment-progress" aria-label={`Item ${i + 1} of ${items.length}`}>{i + 1} / {items.length}</span>
      </TopBarTools>
      {isAbcItem(it) ? (() => {
        // Consecutive ABC letters are practiced together as rows of letters (Ricardo, Dec 21).
        let end = i
        while (end + 1 < items.length && isAbcItem(items[end + 1])) end++
        const run = [...new Set(items.slice(i, end + 1).map((x) => abcLetterOf(x.value) ?? x.value))]
        const after = () => setI(end + 1)
        return (
          <AbcRowLesson key={`${round}-${i}-abc`} letters={run} start={abcLetterOf(it.value) ?? undefined} title={progress}
            onLetterDone={(l) => { void recordTracing(child?.id, 'letter', l); void recordTracing(child?.id, 'word', l + l) }}
            onAllDone={after}
            onNext={after} nextLabel={end + 1 < items.length ? 'Next' : 'Finish'} />
        )
      })()
      : (
        <WordLoopView key={`${round}-${i}-${it.value}`} word={it.value} autoNext lessonTitle={progress}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }}
          nextLabel={i + 1 < items.length ? 'Next' : 'Finish'}
          onNext={() => setI((n) => n + 1)} />
      )}
    </div>
  )
}

function ItemChips({ items, onRemove, dayLabel }: { items: AssignmentItem[]; onRemove?: (it: AssignmentItem) => void; dayLabel: string }) {
  if (!items.length) return <p className="muted small-print" style={{ margin: 0 }}>Nothing assigned.</p>
  return (
    <ul className="row" aria-label={`${dayLabel} assignment`} style={{ listStyle: 'none', padding: 0, margin: 0, flexWrap: 'wrap', gap: '.4rem' }}>
      {items.map((it) => (
        <li key={`${it.kind}-${it.value}`} className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
          <span>{label(it)}{it.kind !== 'words' && <span className="sr-only"> ({kindName(it.kind)})</span>}</span>
          {onRemove && (
            <button type="button" className="btn small secondary" style={{ padding: '0 .4rem', minHeight: 28 }} aria-label={`Remove ${label(it)} from ${dayLabel}`} onClick={() => onRemove(it)}>×</button>
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * Homework page: today's assignment from the teacher, with one tap to start practicing, and the plan for the whole week.
 * Hidden until a teacher has assigned something this week (or for the next school day).
 */
export function TodaysAssignmentPanel({ onPractice, onOpenWeek }: {
  onPractice: (items: AssignmentItem[], title: string) => void
  onOpenWeek?: () => void
}) {
  const [today, setToday] = useState<Awaited<ReturnType<typeof getTodaysAssignment>> | null>(null)
  const [showWeek, setShowWeek] = useState(false)
  useEffect(() => { let alive = true; getTodaysAssignment(new Date()).then((t) => { if (alive) setToday(t) }); return () => { alive = false } }, [])
  if (!today || !hasAnyItems(today.plan)) return null
  const name = dayName(today.day)
  const heading = today.isToday ? 'Today’s assignment' : `Next assignment · ${name}`
  const practiceTitle = today.isToday ? 'Today’s assignment' : `${name}’s assignment`
  return (
    <section className="card stack" aria-label="Teacher’s assignment" data-testid="todays-assignment" style={{ borderWidth: 4 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>📝 {heading}</h2>
        <button type="button" className="btn" disabled={!today.items.length} onClick={() => onPractice(today.items, practiceTitle)} data-testid="start-assignment">
          {today.isToday ? 'Start today’s assignment' : `Start ${name}’s assignment`}
        </button>
      </div>
      <ItemChips items={today.items} dayLabel={today.isToday ? 'Today' : name} />
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="btn small secondary" aria-expanded={showWeek} onClick={() => setShowWeek((s) => !s)} data-testid="toggle-week-plan">
          {showWeek ? 'Hide the week’s plan' : 'See the week’s plan'}
        </button>
        {onOpenWeek && <button type="button" className="btn small secondary" onClick={onOpenWeek}>Weekly assignments</button>}
      </div>
      {showWeek && <WeekPlanView plan={today.plan} highlight={today.day} onPractice={onPractice} />}
    </section>
  )
}

/** The week's days and their items; each day with items can be practiced. */
export function WeekPlanView({ plan, highlight, onPractice }: { plan: WeeklyAssignments; highlight?: DayId | null; onPractice?: (items: AssignmentItem[], title: string) => void }) {
  return (
    <div className="week-subjects" data-testid="week-plan" role="list" aria-label={`Week’s plan, ${scheduleLabel(plan.schedule)}`}>
      {daysFor(plan.schedule).map((d) => {
        const items = itemsForDay(plan, d.id)
        return (
          <div key={d.id} role="listitem" className="card stack" style={{ gap: '.4rem', borderColor: highlight === d.id ? 'var(--leaf)' : undefined }}>
            <strong>{d.label}{highlight === d.id && <span className="badge" style={{ marginLeft: '.4rem' }}>Today</span>}</strong>
            <ItemChips items={items} dayLabel={d.label} />
            {onPractice && items.length > 0 && (
              <button type="button" className="btn small secondary" onClick={() => onPractice(items, `${d.label}’s assignment`)}>Practice {d.short}</button>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Teacher builder: pick the schedule, fill each day (or the same for the whole week), repeat a week that was not learned yet. */
export function WeeklyAssignmentsBuilder({ onBack }: { onBack?: () => void }) {
  const { isAdmin } = useSession()
  const [weekOf, setWeekOf] = useState(() => mondayOf(new Date()))
  const [plan, setPlan] = useState<WeeklyAssignments | null>(null)
  const [source, setSource] = useState<PlanSource>('none')
  const [day, setDay] = useState<DayId>(() => dayIdOf(new Date()) ?? 'mon')
  const [kind, setKind] = useState<Subject>('words')
  const [pool, setPool] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [text, setText] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [gate, setGate] = useState(false)
  const [confirmRepeat, setConfirmRepeat] = useState(false)

  const load = useCallback(async (w: string) => {
    const r = await getWeeklyAssignments(w)
    setPlan(r.plan); setSource(r.source); setConfirmRepeat(false)
  }, [])
  useEffect(() => { void load(weekOf) }, [weekOf, load])
  useEffect(() => { let alive = true; loadPool(kind).then((p) => { if (alive) setPool(p) }); return () => { alive = false } }, [kind])

  if (!plan) return <p className="muted">Loading weekly assignments…</p>

  const days = daysFor(plan.schedule)
  const editDay: DayId = days.some((d) => d.id === day) ? day : days[days.length - 1].id
  const items = itemsForDay(plan, editDay)
  const editLabel = plan.sameForWeek ? 'Every day' : dayName(editDay)
  const update = (p: WeeklyAssignments) => { setPlan(p); setNotice(null) }
  const setItems = (next: AssignmentItem[]) => update(setDayItems(plan, editDay, next))

  const add = (value: string, k: Subject = kind) => {
    const v = k === 'abc' ? value : cleanWord(value)
    if (!v) return
    setItems(addItem(items, { kind: k, value: v }))
  }
  const addTyped = () => {
    const t = typed.trim()
    if (!t) return
    if (kind === 'words') { add(t); setTyped(''); return }
    // numbers / letters: match the pool by label ("7", "seven", "A", "A a")
    const hit = pool.find((p) => itemLabel(kind, p).toLowerCase() === t.toLowerCase() || p.toLowerCase() === t.toLowerCase())
      ?? (kind === 'abc' ? pool.find((p) => p[0].toLowerCase() === t[0].toLowerCase()) : undefined)
      ?? (kind === 'numbers' && /^\d+$/.test(t) ? pool.find((p) => numberOfWord(p) === Number(t)) : undefined)
    if (hit) { add(hit); setTyped('') } else setNotice(kind === 'numbers' ? 'Pick a number from the list, or type it as a word (seven).' : 'Type a letter from A to Z.')
  }
  const addFromText = () => {
    const r = parseAssignmentText(text)
    if (!r.word) { setNotice('I could not find the word. Put it in quotes, like “thank you”.'); return }
    add(r.word, 'words'); setText('')
  }

  const save = async () => {
    await saveFamilyAssignments(plan)
    setSource("family")
    setNotice('Saved. It shows on the Homework page.')
  }
  const publish = async () => {
    await saveSchoolAssignments(plan)
    setNotice('Saved as the school assignments for this week.')
  }
  const repeat = async () => {
    const nextWeek = addWeeks(weekOf, 1)
    const existing = await getWeeklyAssignments(nextWeek)
    if (existing.source !== 'none' && hasAnyItems(existing.plan) && !confirmRepeat) { setConfirmRepeat(true); return }
    await saveFamilyAssignments(copyToWeek(plan, nextWeek))
    setConfirmRepeat(false)
    setWeekOf(nextWeek)
    setNotice(`Repeated: the week of ${weekLabel(nextWeek)} now has the same assignments.`)
  }

  return (
    <div className="stack" data-testid="weekly-builder">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>Weekly assignments</h1>
        {onBack && <TopBarTools><button type="button" className="btn small secondary" onClick={onBack}>Weekly plan</button></TopBarTools>}
      </div>
      <p className="muted" style={{ margin: 0 }}>Choose what students practice each day. Families see today’s assignment on the Homework page.</p>

      <div className="row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn small secondary" aria-label="Previous week" onClick={() => setWeekOf(addWeeks(weekOf, -1))}>‹</button>
        <strong data-testid="builder-week">Week of {weekLabel(weekOf)}</strong>
        <button type="button" className="btn small secondary" aria-label="Next week" onClick={() => setWeekOf(addWeeks(weekOf, 1))}>›</button>
        {weekOf !== mondayOf(new Date()) && <button type="button" className="btn small secondary" onClick={() => setWeekOf(mondayOf(new Date()))}>This week</button>}
      </div>

      <div className="row" role="group" aria-label="Week schedule" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <span>Schedule:</span>
        {(['mon-fri', 'mon-thu'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={plan.schedule === s} className={`btn small ${plan.schedule === s ? '' : 'secondary'}`} onClick={() => { if (plan.schedule !== s) update({ ...plan, schedule: s }) }}>
            {scheduleLabel(s)}
          </button>
        ))}
      </div>

      <label className="row" style={{ flexDirection: 'row', alignItems: 'center', gap: '.5rem' }}>
        <input type="checkbox" checked={plan.sameForWeek} onChange={(e) => update(setSameForWeek(plan, e.target.checked, editDay))} data-testid="same-for-week" />
        <span><strong>Same for whole week</strong> — every day has the same assignment (good when it takes more than a day to learn).</span>
      </label>

      {!plan.sameForWeek && (
        <div className="row" role="tablist" aria-label="Day" style={{ flexWrap: 'wrap' }}>
          {days.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={editDay === d.id} className={`btn small ${editDay === d.id ? '' : 'secondary'}`} onClick={() => setDay(d.id)}>
              {d.label}{(plan.days[d.id] ?? []).length ? ` (${(plan.days[d.id] ?? []).length})` : ''}
            </button>
          ))}
        </div>
      )}

      <section className="card stack" aria-label={`${editLabel} assignment`}>
        <h2 style={{ margin: 0 }}>{editLabel}</h2>
        <ItemChips items={items} dayLabel={editLabel} onRemove={(it) => setItems(items.filter((x) => !(x.kind === it.kind && x.value === it.value)))} />

        <div className="row" role="group" aria-label="Kind of practice" style={{ flexWrap: 'wrap' }}>
          {SUBJECTS.map((s) => (
            <button key={s.id} type="button" aria-pressed={kind === s.id} className={`btn small ${kind === s.id ? '' : 'secondary'}`} onClick={() => { setKind(s.id); setTyped('') }}>{s.label}</button>
          ))}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', alignItems: 'end' }}>
          <label>{kind === 'words' ? 'Add a word' : kind === 'numbers' ? 'Add a number word' : 'Add a letter'}
            <input value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="builder-typed"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped() } }} />
          </label>
          <button type="button" className="btn small" disabled={!typed.trim()} onClick={addTyped}>Add</button>
        </div>
        {kind === 'words' && (
          <div className="row" style={{ flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ flex: '1 1 240px' }}>Or type the assignment in a sentence
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={'Learn how to say "thank you" today'} data-testid="builder-sentence" />
            </label>
            <button type="button" className="btn small secondary" disabled={!text.trim()} onClick={addFromText}>Find the word</button>
          </div>
        )}
        <div className="row" role="list" aria-label={`${kindName(kind)} to choose`} style={{ flexWrap: 'wrap', maxHeight: 220, overflowY: 'auto' }}>
          {pool.map((p) => {
            const on = items.some((i) => i.kind === kind && i.value === p)
            return (
              <button key={p} type="button" role="listitem" aria-pressed={on} className={`btn small ${on ? '' : 'secondary'}`} aria-label={`${on ? 'Remove' : 'Add'} ${itemLabel(kind, p)}`}
                onClick={() => on ? setItems(items.filter((i) => !(i.kind === kind && i.value === p))) : add(p)}>
                {itemLabel(kind, p)}
              </button>
            )
          })}
        </div>
        {!plan.sameForWeek && items.length > 0 && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn small secondary" onClick={() => {
              const d = { ...plan.days }
              for (const x of days) d[x.id] = [...items]
              update({ ...plan, days: d })
            }}>Copy {editLabel} to every day</button>
          </div>
        )}
      </section>

      {notice && <p className="notice" role="status">{notice}</p>}
      {confirmRepeat && (
        <p role="alert" className="notice">Next week already has assignments. Tap “Repeat this week” again to replace them.</p>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="btn" onClick={save} data-testid="save-assignments">Save</button>
        {isAdmin && <button type="button" className="btn secondary" onClick={() => setGate(true)}>Save as school assignments</button>}
        <button type="button" className="btn secondary" disabled={!hasAnyItems(plan)} onClick={repeat} data-testid="repeat-week">↻ Repeat this week (next week)</button>
        {source === 'family' && (
          <button type="button" className="btn small secondary" onClick={async () => { await clearFamilyAssignments(weekOf); await load(weekOf); setNotice('Back to the school assignments.') }}>Use the school assignments</button>
        )}
      </div>
      {source === 'school' && <p className="muted small-print">Showing the school assignments for this week.</p>}

      <h2 style={{ margin: 0 }}>Preview</h2>
      <WeekPlanView plan={plan} highlight={weekOf === mondayOf(new Date()) ? dayIdOf(new Date()) : null} />

      {gate && (
        <GrownUpGate reason="To save these as the school assignments for everyone" onCancel={() => setGate(false)} onPass={async () => { setGate(false); await publish() }} />
      )}
    </div>
  )
}
