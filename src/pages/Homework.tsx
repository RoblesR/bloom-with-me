import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TopBarTools } from '../components/TopBar'
import { InkRegion } from '../components/InkRegion'
import { SignPanel } from '../components/SignPanel'
import { WordLoopView } from '../components/WordLoopView'
import { parentRoleForWord } from '../lib/cards/parentPhotos'
import { WordPicture } from '../components/WordPicture'
import { useProduceWords, type ProduceWord } from '../lib/lessons/produce'
import { ZOO_ANIMALS, ZOO_GROUPS, type ZooAnimalWord } from '../lib/lessons/zooAnimals'
import { useInkPointer } from '../lib/ui/useInkPointer'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { CustomWordListEditor } from '../components/CustomWordListEditor'
import { FARM_ANIMAL_WORDS } from '../lib/lessons/farmAnimals'
import { combinedWords, usePracticeList } from '../lib/lessons/customWordList'
import { getTodaysAssignment } from '../lib/lessons/weeklyAssignments'
import { Link } from 'react-router-dom'
import { recordTracing } from '../lib/progress/tracing'
import { useSession } from '../lib/auth/Session'
import { uid } from '../lib/storage/store'
import { sayPhrase } from '../lib/i18n/say'
import { detectLanguage, getLanguages, setActiveLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { signLanguageOf } from '../lib/i18n/languages'
import { loadSettings } from '../lib/settings'
import { pictogramFor, type PictogramId } from '../lib/board/concepts'
import {
  CARD_LIBRARY, FRAMES, clearFamilyWeek, fillFrame, getProgress, getWeekPlan,
  lessonTitleOf, markCardDone, getCurrentSet, advanceCurrentSet, MAX_SET, moveCard, saveFamilyWeek, saveOrgWeek,
  type LessonCard, type LessonSubject, type SubjectKind, type WeekPlan,
} from '../lib/lessons/lessons'
import { GrownUpGate } from '../components/GrownUpGate'
import { DailyLesson, DailySetPanel } from '../components/DailyLesson'
import type { Subject } from '../lib/lessons/daily'
import { CustomWordDialog } from '../components/CustomWordDialog'
import { canManageBoard } from '../lib/board/boardAccess'
import { AssignmentPractice, TodaysAssignmentPanel, WeeklyAssignmentsBuilder } from '../components/WeeklyAssignments'
import type { AssignmentItem } from '../lib/lessons/weeklyAssignments'

const CRAYONS = [
  { name: 'Red', value: '#E23C3C' },
  { name: 'Orange', value: '#F07800' },
  { name: 'Yellow', value: '#F5D000' },
  { name: 'Green', value: '#2FA84F' },
  { name: 'Light blue', value: '#5EC4E8' },
  { name: 'Blue', value: '#2A6FD6' },
  { name: 'Purple', value: '#7B3FA1' },
  { name: 'Pink', value: '#F472B6' },
  { name: 'Peach', value: '#F5C6A0' },
  { name: 'Brown', value: '#8B4E2A' },
  { name: 'Gray', value: '#8A8A8A' },
  { name: 'Black', value: '#222222' },
] as const

type Mode = 'plan' | 'edit' | 'lesson' | 'word' | 'sentence' | 'draw' | 'daily' | 'produce' | 'zoo' | 'farm' | 'weekly' | 'assignment'
type InkPt = { x: number; y: number }
type InkStroke = { color: string; size: number; pts: InkPt[] }

export function drawingFileName(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `bloom-drawing-${y}-${m}-${day}.png`
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load the worksheet photo.'))
    img.src = src
  })
}

/** Flatten the white page, worksheet photo (contain, centered) and ink into one PNG. Local only. */
async function flattenDrawing(ink: HTMLCanvasElement, photoUrl: string | null): Promise<Blob> {
  const cssW = Math.max(1, ink.clientWidth || ink.getBoundingClientRect().width || ink.width)
  const cssH = Math.max(1, ink.clientHeight || ink.getBoundingClientRect().height || ink.height)
  const dpr = window.devicePixelRatio || 1
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(cssW * dpr))
  out.height = Math.max(1, Math.round(cssH * dpr))
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('Could not prepare the drawing.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  if (photoUrl) {
    const img = await loadImage(photoUrl)
    const scale = Math.min(out.width / img.naturalWidth, out.height / img.naturalHeight)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    ctx.drawImage(img, (out.width - w) / 2, (out.height - h) / 2, w, h)
  }
  ctx.drawImage(ink, 0, 0, out.width, out.height)
  return new Promise((resolve, reject) => {
    const done = (b: Blob | null) => b ? resolve(b) : reject(new Error('Could not make a picture of the drawing.'))
    if (out.toBlob) out.toBlob(done, 'image/png')
    else {
      try {
        const bin = atob(out.toDataURL('image/png').split(',')[1] ?? '')
        const arr = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
        done(new Blob([arr], { type: 'image/png' }))
      } catch (e) { reject(e) }
    }
  })
}

function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

async function shareOrSaveBlob(blob: Blob, name: string) {
  const file = new File([blob], name, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  const can = typeof nav.share === 'function' && typeof nav.canShare === 'function' && (() => { try { return nav.canShare!({ files: [file] }) } catch { return false } })()
  if (can) {
    try { await nav.share({ files: [file], title: 'Free drawing' }); return }
    catch (e) { if ((e as { name?: string }).name === 'AbortError') return }
  }
  downloadBlob(blob, name)
}

function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.title = 'Print drawing'
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument
  if (!doc) { URL.revokeObjectURL(url); iframe.remove(); return }
  doc.open()
  doc.write(`<!doctype html><title>Free drawing</title>
<style>
  html, body { margin: 0; padding: 0; background: #fff; height: 100%; }
  img { display: block; width: 100%; height: 100vh; object-fit: contain; object-position: center; }
  @page { margin: 0.4in; }
  @media print {
    html, body { height: 100%; }
    img { width: 100%; height: 100%; max-height: 100vh; object-fit: contain; }
  }
</style>
<img src="${url}" alt="Free drawing" />`)
  doc.close()
  const cleanup = () => { URL.revokeObjectURL(url); iframe.remove() }
  const go = () => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    iframe.contentWindow?.addEventListener('afterprint', cleanup)
    setTimeout(cleanup, 60_000)
  }
  const img = doc.querySelector('img')
  if (img && !img.complete) img.onload = go
  else go()
}

function CrayonSwatch({ name, value, selected, onSelect }: { name: string; value: string; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} aria-label={name}
      className={`crayon${selected ? ' is-on' : ''}`} onClick={onSelect}>
      <svg viewBox="0 0 36 88" className="crayon-shape" aria-hidden="true">
        <polygon points="18,2 32,22 4,22" fill={value} stroke="#3a2a18" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="4" y="21" width="28" height="62" rx="3" fill={value} stroke="#3a2a18" strokeWidth="1.5" />
        <rect x="4" y="34" width="28" height="16" fill="#fff" opacity="0.35" />
        <polygon points="18,2 26,14 10,14" fill="#fff" opacity="0.28" />
      </svg>
    </button>
  )
}


/** Weekly 3-subject homework: sentence frames, vocab flashcards, whole-word trace, then the full sentence. Free drawing stays as a secondary tool. */
/**
 * Parent Practice List card on Homework: every parent (signed in or not, no teacher role needed) can pick the words
 * their child traces, spells and signs. The teacher's assignment is never changed; the parent's words are extras on top.
 */
export function ParentWordListCard({ onPractice }: { onPractice: (items: AssignmentItem[], title: string) => void }) {
  const { child } = useCurrentChild()
  const { list } = usePracticeList(child?.id)
  const [open, setOpen] = useState(false)
  const [teacherItems, setTeacherItems] = useState<AssignmentItem[]>([])
  useEffect(() => { let alive = true; getTodaysAssignment(new Date()).then((t) => { if (alive) setTeacherItems(t.items) }).catch(() => {}); return () => { alive = false } }, [])
  const teacherCount = combinedWords(teacherItems, []).length
  const combined = combinedWords(teacherItems, list.words)
  const asItems = (ws: string[]): AssignmentItem[] => ws.map((w) => ({ kind: 'words', value: w }))
  return (
    <section className="card stack" aria-label="My child’s word list" data-testid="parent-word-list" style={{ gap: '.5rem' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>📝 My child’s word list</h2>
        <button type="button" className="btn" onClick={() => setOpen(true)} data-testid="edit-parent-word-list">
          {list.words.length ? 'Edit my word list' : 'Pick my words'}
        </button>
      </div>
      <p className="muted small-print" style={{ margin: 0 }}>
        Parents: choose exactly which words {child ? child.name : 'your child'} should trace, spell and sign.
        {teacherCount > 0 && ' The teacher’s assignment stays as it is; your words are extra practice on top.'}
      </p>
      {list.words.length > 0 && (
        <ul className="row" aria-label="My practice words" style={{ listStyle: 'none', padding: 0, margin: 0, flexWrap: 'wrap', gap: '.4rem' }}>
          {list.words.map((w) => <li key={w} className="badge">{w}</li>)}
        </ul>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {list.words.length > 0 && (
          <button type="button" className="btn small" data-testid="practice-parent-list" onClick={() => onPractice(asItems(list.words), 'My word list')}>▶ Practice my list ({list.words.length})</button>
        )}
        {teacherCount > 0 && list.words.length > 0 && (
          <button type="button" className="btn small secondary" data-testid="practice-parent-combined" onClick={() => onPractice(asItems(combined), 'Teacher’s assignment + my extras')}>▶ Teacher’s assignment + my extras</button>
        )}
        {(list.words.length > 0 || teacherCount > 0) && <Link className="btn small secondary" to={`/trace?word=${encodeURIComponent((list.words[0] ?? combined[0]) ?? 'APPLE')}`}>Open in Trace &amp; sign</Link>}
      </div>
      {open && <CustomWordListEditor teacherItems={teacherItems} onClose={() => setOpen(false)}
        onPractice={(words, mode) => { setOpen(false); if (words.length) onPractice(asItems(words), mode === 'combined' ? 'Teacher’s assignment + my extras' : 'My word list') }} />}
    </section>
  )
}

export function Homework() {
  const { child } = useCurrentChild()
  const { parent, isAdmin, isStaff, isTeacher, isSigner } = useSession()
  const [week, setWeek] = useState(1)
  /** The child's current set (lessons:current:<childId>); the page opens on it. Null = no child chosen. */
  const [current, setCurrent] = useState<number | null>(null)
  const [unlockGate, setUnlockGate] = useState(false)
  const canUnlock = !!parent && canManageBoard({ signedIn: true, isAdmin, isStaff, isTeacher, isSigner })
  useEffect(() => {
    let alive = true
    setUnlockGate(false)
    if (!child) { setCurrent(null); return }
    getCurrentSet(child.id).then((n) => { if (alive) { setCurrent(n); setWeek(n) } })
    return () => { alive = false }
  }, [child?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [plan, setPlan] = useState<WeekPlan | null>(null)
  const [done, setDone] = useState<string[]>([])
  const [mode, setMode] = useState<Mode>('plan')
  const [dailySubject, setDailySubject] = useState<Subject>('words')
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [card, setCard] = useState<LessonCard | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newWord, setNewWord] = useState(false)
  const [produceIndex, setProduceIndex] = useState(0)
  const produce = useProduceWords()
  const [zooIndex, setZooIndex] = useState(0)
  const [farmIndex, setFarmIndex] = useState(0)
  // Teacher weekly assignments: the builder opens from ?weekly=1 (Classroom page link) for grown-ups who manage the board.
  const [assignment, setAssignment] = useState<{ items: AssignmentItem[]; title: string } | null>(null)
  // ?weekly=1 (link from the Classroom page) opens the builder. Read from the URL directly so Homework still renders outside a Router (tests).
  const [wantsWeekly, setWantsWeekly] = useState(() => { try { return new URLSearchParams(window.location.search).get('weekly') === '1' } catch { return false } })

  const load = async (w = week) => {
    const p = await getWeekPlan(w)
    setPlan(p)
    if (child) setDone((await getProgress(child.id, w)).done)
    else setDone([])
  }
  useEffect(() => { load(week) }, [week, child?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const subject = plan?.subjects.find((s) => s.id === subjectId) ?? null

  const cardIndex = subject && card ? subject.cards.findIndex((c) => c.id === card.id) : -1
  const nextCard = subject && cardIndex >= 0 ? subject.cards[cardIndex + 1] ?? null : null

  if (mode === 'word' && card && subject && plan) {
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => setMode('lesson')}>Back to {subject.title}</button>
        </TopBarTools>
        <WordLoopView key={`${card.id}-${card.word}`} word={card.word} lessonTitle={lessonTitleOf(plan.week, subject)}
          autoNext praiseFirst={false}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={async (w, run) => {
            if (run === 1) recordTracing(child?.id, 'word', w)
            if (child) setDone((await markCardDone(child.id, plan.week, card.id)).done)
          }}
          nextLabel={nextCard ? 'Next word' : 'Next: the sentence'}
          onNext={() => { if (nextCard) setCard(nextCard); else setMode('sentence') }} />
      </div>
    )
  }

  if (mode === 'sentence' && card && subject) {
    return <SentenceCard subject={subject} card={card} onBack={() => setMode('lesson')} />
  }

  if (mode === 'lesson' && subject && plan) {
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => { setMode('plan'); setSubjectId(null) }}>Weekly plan</button>
        </TopBarTools>
        <h1>{lessonTitleOf(plan.week, subject)}</h1>
        <LessonFrame subject={subject} />
        <h2>Words</h2>
        <div className="lesson-cards" role="list">
          {subject.cards.map((c) => (
            <button key={c.id} type="button" role="listitem" className={`picture-choice ${done.includes(c.id) ? 'on' : ''}`}
              onClick={() => { setCard(c); setMode('word') }}>
              {(c.photo && !parentRoleForWord(c.word)) ? <img src={c.photo} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 12 }} /> : <WordPicture word={c.word} size={80} />}
              <span>{c.word.toLowerCase()}</span>
              {done.includes(c.id) && <span className="sr-only">done</span>}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (mode === 'edit' && plan) {
    return (
      <WeekEditor plan={plan} isAdmin={isAdmin}
        onChange={setPlan}
        onCancel={() => { setMode('plan'); load() }}
        onSaved={async (msg) => { setNotice(msg); setMode('plan'); await load(plan.week) }} />
    )
  }

  if (mode === 'draw') {
    return <FreeDrawing onBack={() => setMode('plan')} />
  }

  if (mode === 'daily') {
    return <DailyLesson subject={dailySubject} onBack={() => setMode('plan')} />
  }

  if (mode === 'produce' && produce.length) {
    const i = Math.min(produceIndex, produce.length - 1)
    const w = produce[i].word
    const nextW = produce[i + 1]?.word
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => setMode('plan')}>Weekly plan</button>
        </TopBarTools>
        <WordLoopView key={`produce-${w}`} word={w} lessonTitle="Fruits and vegetables"
          autoNext praiseFirst={false}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={(done, run) => { if (run === 1) recordTracing(child?.id, 'word', done) }}
          nextLabel={nextW ? 'Next word' : 'Back to the fruits and vegetables'}
          onNext={() => { if (nextW) setProduceIndex(i + 1); else setMode('plan') }} />
      </div>
    )
  }

  if (mode === 'farm' && FARM_ANIMAL_WORDS.length) {
    const i = Math.min(farmIndex, FARM_ANIMAL_WORDS.length - 1)
    const w = FARM_ANIMAL_WORDS[i]
    const nextW = FARM_ANIMAL_WORDS[i + 1]
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => setMode('plan')}>Weekly plan</button>
        </TopBarTools>
        <WordLoopView key={`farm-${w}`} word={w} lessonTitle="Farm Animals"
          autoNext praiseFirst={false}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={(done, run) => { if (run === 1) recordTracing(child?.id, 'word', done) }}
          nextLabel={nextW ? 'Next animal' : 'Back to the farm animals'}
          onNext={() => { if (nextW) setFarmIndex(i + 1); else setMode('plan') }} />
      </div>
    )
  }

  if (mode === 'zoo' && ZOO_ANIMALS.length) {
    const i = Math.min(zooIndex, ZOO_ANIMALS.length - 1)
    const item = ZOO_ANIMALS[i]
    const w = item.word
    const nextW = ZOO_ANIMALS[i + 1]?.word
    const groupLabel = ZOO_GROUPS.find((g) => g.id === item.group)?.label ?? 'Animals'
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => setMode('plan')}>Weekly plan</button>
        </TopBarTools>
        <WordLoopView key={`zoo-${w}`} word={w} lessonTitle={groupLabel}
          autoNext praiseFirst={false}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={(done, run) => { if (run === 1) recordTracing(child?.id, 'word', done) }}
          nextLabel={nextW ? 'Next animal' : 'Back to the animals'}
          onNext={() => { if (nextW) setZooIndex(i + 1); else setMode('plan') }} />
      </div>
    )
  }

  const closeWeekly = () => {
    setMode('plan')
    if (wantsWeekly) {
      setWantsWeekly(false)
      try { const u = new URL(window.location.href); u.searchParams.delete('weekly'); window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash) } catch { /* ignore */ }
    }
  }
  if ((mode === 'weekly' || wantsWeekly) && canUnlock) {
    return <WeeklyAssignmentsBuilder onBack={closeWeekly} />
  }
  if (mode === 'assignment' && assignment) {
    return <AssignmentPractice items={assignment.items} title={assignment.title} onBack={() => { setAssignment(null); setMode('plan') }} />
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h1>Weekly lessons</h1>
        <TopBarTools>
          <label className="row" style={{ flexDirection: 'row' }}>Week
            <input type="number" min={1} max={40} value={week} onChange={(e) => setWeek(Math.max(1, Number(e.target.value) || 1))} style={{ width: 64 }} />
          </label>
          <button type="button" className="btn small secondary" onClick={() => setMode('draw')}>Free drawing</button>
        </TopBarTools>
      </div>
      {parent && canUnlock && (
        <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn small" onClick={() => setMode('edit')}>Edit this week</button>
          <button type="button" className="btn small secondary" onClick={() => setMode('weekly')} data-testid="open-weekly">📅 Weekly assignments</button>
        </div>
      )}
      <ParentWordListCard onPractice={(items, title) => { setAssignment({ items, title }); setMode('assignment') }} />
      <TodaysAssignmentPanel onPractice={(items, title) => { setAssignment({ items, title }); setMode('assignment') }}
        onOpenWeek={canUnlock ? () => setMode('weekly') : undefined} />
      {parent && canUnlock && !child && <p className="muted small-print">Choose a child (Children page) to see and change which set they are on.</p>}
      {child && current !== null && (
        <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="badge" data-testid="current-set" aria-label={`${child.name} is on set ${current}`}>Set {current}</span>
          {canUnlock && current < MAX_SET && (
            <button type="button" className="btn small" onClick={() => setUnlockGate(true)}>Mark as learned — unlock next set</button>
          )}
          {canUnlock && current >= MAX_SET && <span className="muted small-print">This is the last set.</span>}
        </div>
      )}
      {unlockGate && canUnlock && child && (
        <GrownUpGate reason={`To mark set ${current} as learned and unlock set ${Math.min(MAX_SET, (current ?? 1) + 1)} for ${child.name}`}
          onCancel={() => setUnlockGate(false)}
          onPass={async () => {
            setUnlockGate(false)
            const n = await advanceCurrentSet(child.id)
            setCurrent(n); setWeek(n); setNotice(`${child.name} is now on set ${n}.`)
          }} />
      )}
      <DailySetPanel canAdjust={canUnlock} onStart={() => { setDailySubject('words'); setMode('daily') }} />
      <DailySetPanel subject="numbers" canAdjust={canUnlock} onStart={() => { setDailySubject('numbers'); setMode('daily') }} />
      <DailySetPanel subject="abc" canAdjust={canUnlock} onStart={() => { setDailySubject('abc'); setMode('daily') }} />
      <ProducePanel produce={produce} onStart={(i) => { setProduceIndex(i); setMode('produce') }} />
      <ZooAnimalsPanel animals={ZOO_ANIMALS} onStart={(i) => { setZooIndex(i); setMode('zoo') }} />
      <FarmAnimalsPanel onStart={(i) => { setFarmIndex(i); setMode('farm') }} />
      {canUnlock && (
        <div className="row"><button type="button" className="btn small secondary" onClick={() => setNewWord(true)}>＋ New word for students</button></div>
      )}
      {newWord && <CustomWordDialog onClose={() => setNewWord(false)} />}
      <p className="muted">Each week has three subjects. Open one to hear and see its sentence, then trace each word and use it in the sentence.</p>
      {notice && <p className="notice" role="status">{notice}</p>}
      {!plan ? <p className="muted">Loading this week’s plan…</p> : (
        <div className="week-subjects" role="list">
          {plan.subjects.map((s) => {
            const total = s.cards.length
            const finished = s.cards.filter((c) => done.includes(c.id)).length
            return (
              <button key={s.id} type="button" role="listitem" className="subject-tile" onClick={() => { setSubjectId(s.id); setMode('lesson') }}>
                <h2>{s.title}</h2>
                <p className="phrase-text">{s.frame.replace('___', '…')}</p>
                <p className="muted">{finished} of {total} words</p>
                <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                  {s.cards.slice(0, 6).map((c) => (
                    (c.photo && !parentRoleForWord(c.word))
                      ? <img key={c.id} src={c.photo} alt="" width={40} height={40} style={{ borderRadius: 8, objectFit: 'cover' }} />
                      : <WordPicture key={c.id} word={c.word} size={40} />
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Fruits and vegetables with their shared produce pictures: tap one to practice saying, tracing and fingerspelling it. */
function ProducePanel({ produce, onStart }: { produce: { word: string; group: 'fruits' | 'vegetables' }[]; onStart: (index: number) => void }) {
  if (!produce.length) return null
  return (
    <section className="card stack" aria-label="Fruits and vegetables" data-testid="produce-panel">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Fruits and vegetables</h2>
        <button type="button" className="btn" onClick={() => onStart(0)} data-testid="start-produce">Practice fruits and vegetables</button>
      </div>
      <p className="muted small-print" style={{ margin: 0 }}>Tap a picture to practice saying it, tracing it and spelling it in sign language.</p>
      {(['fruits', 'vegetables'] as const).map((g) => {
        const items = produce.map((p, i) => ({ ...p, i })).filter((p) => p.group === g)
        if (!items.length) return null
        return (
          <div key={g} className="stack">
            <h3 style={{ margin: 0 }}>{g === 'fruits' ? 'Fruits' : 'Vegetables'}</h3>
            <div className="lesson-cards" role="list" aria-label={g === 'fruits' ? 'Fruits' : 'Vegetables'}>
              {items.map((p) => (
                <button key={p.word} type="button" role="listitem" aria-label={p.word.toLowerCase()} className="picture-choice" onClick={() => onStart(p.i)}>
                  <WordPicture word={p.word} size={80} />
                  <span>{p.word.toLowerCase()}</span>
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}

/** Los Angeles Zoo animals, birds, and reptiles & amphibians: built-in 3D cartoon cards, available signed out too. */
function ZooAnimalsPanel({ animals, onStart }: { animals: readonly ZooAnimalWord[]; onStart: (index: number) => void }) {
  if (!animals.length) return null
  return (
    <section className="card stack" aria-label="Pets, Animals, Birds & Reptiles" data-testid="zoo-panel">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Pets, Animals, Birds &amp; Reptiles</h2>
        <button type="button" className="btn" onClick={() => onStart(0)} data-testid="start-zoo">Practice zoo animals</button>
      </div>
      <p className="muted small-print" style={{ margin: 0 }}>Tap an animal to practice saying it, tracing it and spelling it in sign language.</p>
      {ZOO_GROUPS.map((g) => {
        const items = animals.map((a, i) => ({ ...a, i })).filter((a) => a.group === g.id)
        if (!items.length) return null
        return (
          <div key={g.id} className="stack">
            <h3 style={{ margin: 0 }}>{g.label}</h3>
            <div className="lesson-cards" role="list" aria-label={g.label}>
              {items.map((a) => (
                <button key={a.word} type="button" role="listitem" aria-label={a.word.toLowerCase()} className="picture-choice" onClick={() => onStart(a.i)}>
                  <WordPicture word={a.word} size={80} />
                  <span>{a.word.toLowerCase()}</span>
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}

/** Farm Animals: built-in 3D cartoon cards (COW, PIG, HORSE...), available signed out too. */
function FarmAnimalsPanel({ onStart }: { onStart: (index: number) => void }) {
  return (
    <section className="card stack" aria-label="Farm Animals" data-testid="farm-panel">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Farm Animals</h2>
        <button type="button" className="btn" onClick={() => onStart(0)} data-testid="start-farm">Practice farm animals</button>
      </div>
      <p className="muted small-print" style={{ margin: 0 }}>Tap a farm animal to practice saying it, tracing it and spelling it in sign language.</p>
      <div className="lesson-cards" role="list" aria-label="Farm Animals">
        {FARM_ANIMAL_WORDS.map((w, i) => (
          <button key={w} type="button" role="listitem" aria-label={w.toLowerCase()} className="picture-choice" onClick={() => onStart(i)}>
            <WordPicture word={w} size={80} />
            <span>{w.toLowerCase()}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Week editor (Food subject): add any fruit or vegetable, with its shared produce picture, to the week's assignment. */
function ProduceAdd({ produce, onAdd }: { produce: ProduceWord[]; onAdd: (c: LessonCard) => void }) {
  if (!produce.length) return null
  return (
    <div className="stack" data-testid="produce-add">
      <p className="muted small-print" style={{ margin: 0 }}>Add a fruit or vegetable:</p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {produce.map((p) => (
          <button key={p.word} type="button" className="btn small secondary" onClick={() => onAdd({ id: uid('card_'), word: p.word, pictogram: pictogramFor(p.word, null, 'food') })}>
            Add {p.word.toLowerCase()}
          </button>
        ))}
      </div>
    </div>
  )
}

function LessonFrame({ subject }: { subject: LessonSubject }) {
  const { langs } = useLanguages()
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    const typedIn = detectLanguage(subject.frame, getLanguages())
    setActiveLanguage(typedIn)
    sayPhrase(subject.frame.replace('___', ''), 'both', typedIn)
    setNonce(Date.now())
  }, [subject.id, subject.frame])
  const signLanguages = langs.map(signLanguageOf)
  return (
    <article className="lesson-frame" data-testid="lesson-frame">
      <p className="phrase-text">{subject.frame}</p>
      <SignPanel text={subject.frame.replace('___', '')} nonce={nonce} signLanguages={signLanguages} />
    </article>
  )
}

function SentenceCard({ subject, card, onBack }: { subject: LessonSubject; card: LessonCard; onBack: () => void }) {
  const { langs } = useLanguages()
  const sentence = fillFrame(subject.frame, card.word, subject.kind)
  const [nonce, setNonce] = useState(0)
  const [celebrating, setCelebrating] = useState(false)
  useEffect(() => {
    const typedIn = detectLanguage(sentence, getLanguages())
    setActiveLanguage(typedIn)
    sayPhrase(sentence, 'both', typedIn)
    setNonce(Date.now())
    if (loadSettings().celebrateAnimations === false) return
    setCelebrating(true)
    const t = window.setTimeout(() => setCelebrating(false), 1600)
    return () => window.clearTimeout(t)
  }, [sentence])
  const signLanguages = langs.map(signLanguageOf)
  return (
    <div className="stack">
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onBack}>Back to {subject.title}</button>
      </TopBarTools>
      <article className="lesson-sentence" data-testid="lesson-sentence">
        <span className={`word-card-art${celebrating ? ' is-celebrating' : ''}`} data-testid="word-card-art">
          <span className="celebrate-petals" aria-hidden="true" />
          {(card.photo && !parentRoleForWord(card.word)) ? <img src={card.photo} alt="" style={{ width: 200, height: 200, objectFit: 'cover', borderRadius: 24 }} /> : <WordPicture word={card.word} size={200} />}
        </span>
        <p className="phrase-text">{sentence}</p>
        <SignPanel text={sentence} nonce={nonce} signLanguages={signLanguages} />
      </article>
    </div>
  )
}

function WeekEditor({ plan, isAdmin, onChange, onCancel, onSaved }: {
  plan: WeekPlan
  isAdmin: boolean
  onChange: (p: WeekPlan) => void
  onCancel: () => void
  onSaved: (msg: string) => void | Promise<void>
}) {
  const setSubject = (i: number, s: LessonSubject) => {
    const subjects = plan.subjects.map((x, k) => (k === i ? s : x))
    onChange({ ...plan, subjects })
  }
  const swapKind = (i: number, kind: SubjectKind) => {
    const meta = FRAMES[kind]
    const used = new Set(plan.subjects.filter((_, k) => k !== i).map((s) => s.kind))
    if (used.has(kind)) return
    setSubject(i, { ...plan.subjects[i], kind, title: meta.title, frame: meta.frame, cards: CARD_LIBRARY[kind].map((c) => ({ id: uid('card_'), word: c.word, pictogram: c.pictogram })) })
  }
  return (
    <div className="stack">
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn small" onClick={async () => { await saveFamilyWeek(plan); await onSaved('Saved for your family.') }}>Save</button>
        {isAdmin && <button type="button" className="btn small secondary" onClick={async () => { await saveOrgWeek(plan); await onSaved('Saved as the school template.') }}>Save as school template</button>}
        <button type="button" className="btn small secondary" onClick={async () => { await clearFamilyWeek(plan.week); onChange(await getWeekPlan(plan.week)); await onSaved('Reset to the default week.') }}>Reset to defaults</button>
      </TopBarTools>
      <h1>Edit week {plan.week}</h1>
      <p className="muted">Pick three subjects and add, remove, or reorder the cards in each. Changes save for your family. School-wide templates can be saved by a Bloom admin.</p>
      {plan.subjects.map((s, i) => (
        <section key={s.id} className="card stack" aria-label={`${s.title} cards`}>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <label>Subject
              <select value={s.kind} onChange={(e) => swapKind(i, e.target.value as SubjectKind)} aria-label={`Subject ${i + 1}`}>
                {(Object.keys(FRAMES) as SubjectKind[]).map((k) => (
                  <option key={k} value={k} disabled={plan.subjects.some((x, j) => j !== i && x.kind === k)}>{FRAMES[k].title}</option>
                ))}
              </select>
            </label>
            <p className="phrase-text" style={{ margin: 0 }}>{s.frame}</p>
          </div>
          <ul className="edit-cards">
            {s.cards.map((c) => (
              <li key={c.id} className="row" style={{ flexWrap: 'wrap' }}>
                {(c.photo && !parentRoleForWord(c.word)) ? <img src={c.photo} alt="" width={48} height={48} style={{ borderRadius: 8, objectFit: 'cover' }} /> : <WordPicture word={c.word} size={48} />}
                <label>
                  <span className="sr-only">Word</span>
                  <input value={c.word} onChange={(e) => setSubject(i, { ...s, cards: s.cards.map((x) => x.id === c.id ? { ...x, word: e.target.value.toUpperCase().replace(/[^A-Z ]/g, '') } : x) })} aria-label="Word" size={10} />
                </label>
                <button type="button" className="btn small secondary" onClick={() => setSubject(i, { ...s, cards: moveCard(s.cards, c.id, -1) })} aria-label={`Move ${c.word} up`}>↑</button>
                <button type="button" className="btn small secondary" onClick={() => setSubject(i, { ...s, cards: moveCard(s.cards, c.id, 1) })} aria-label={`Move ${c.word} down`}>↓</button>
                <button type="button" className="btn small secondary" onClick={() => setSubject(i, { ...s, cards: s.cards.filter((x) => x.id !== c.id) })}>Remove</button>
              </li>
            ))}
          </ul>
          <AddCard subject={s} onAdd={(card) => setSubject(i, { ...s, cards: [...s.cards, card] })} />
        </section>
      ))}
    </div>
  )
}

function AddCard({ subject, onAdd }: { subject: LessonSubject; onAdd: (c: LessonCard) => void }) {
  const produce = useProduceWords()
  const [word, setWord] = useState('')
  const [pic, setPic] = useState<PictogramId>(CARD_LIBRARY[subject.kind][0]?.pictogram ?? 'talk')
  const unused = CARD_LIBRARY[subject.kind].filter((c) => !subject.cards.some((x) => x.word === c.word))
  // Same handling for the camera and the library: read the file as-is and add the card (as before).
  const addPhotoCard = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const r = new FileReader()
    r.onload = () => {
      const w = word.toUpperCase().replace(/[^A-Z ]/g, '').trim() || 'PHOTO'
      onAdd({ id: uid('card_'), word: w, pictogram: pic, photo: String(r.result) })
      setWord('')
    }
    r.readAsDataURL(f)
  }
  return (
    <div className="stack">
      {subject.kind === 'food' && <ProduceAdd produce={produce.filter((p) => !subject.cards.some((x) => x.word === p.word))} onAdd={onAdd} />}
      {unused.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {unused.map((c) => (
            <button key={c.word} type="button" className="btn small secondary" onClick={() => onAdd({ id: uid('card_'), word: c.word, pictogram: c.pictogram })}>
              Add {c.word.toLowerCase()}
            </button>
          ))}
        </div>
      )}
      <form className="row" style={{ flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); const w = word.toUpperCase().replace(/[^A-Z ]/g, '').trim(); if (!w) return; onAdd({ id: uid('card_'), word: w, pictogram: pic }); setWord('') }}>
        <label>New word<input value={word} onChange={(e) => setWord(e.target.value)} size={10} /></label>
        <label>Picture
          <select value={pic} onChange={(e) => setPic(e.target.value as PictogramId)}>
            {CARD_LIBRARY[subject.kind].map((c) => <option key={c.pictogram} value={c.pictogram}>{c.word.toLowerCase()}</option>)}
          </select>
        </label>
        <span className="row" role="group" aria-label="Photo for the new card" style={{ gap: '.3rem' }}>
          <label className="btn small secondary">Take a photo
            <input type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo for the new card" onChange={addPhotoCard} />
          </label>
          <label className="btn small secondary">Choose a picture
            <input type="file" accept="image/*" hidden aria-label="Choose a picture for the new card" onChange={addPhotoCard} />
          </label>
        </span>
        <button className="btn small" type="submit">Add card</button>
      </form>
    </div>
  )
}

function FreeDrawing({ onBack }: { onBack: () => void }) {
  const { parent } = useSession()
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const strokes = useRef<InkStroke[]>([])
  const last = useRef<InkPt | null>(null)
  const [color, setColor] = useState<string>(CRAYONS[0].value)
  const [size, setSize] = useState(10)
  const [bg, setBg] = useState<string | null>(null)
  const useWorksheet = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setBg(URL.createObjectURL(f)) }
  const [crayonsOpen, setCrayonsOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareError, setShareError] = useState('')
  const current = CRAYONS.find((c) => c.value === color) ?? CRAYONS[0]

  useEffect(() => () => { if (bg) URL.revokeObjectURL(bg) }, [bg])

  useEffect(() => {
    document.body.classList.add('no-scroll')
    const main = document.getElementById('main')
    const stop = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    const opts: AddEventListenerOptions = { passive: false }
    main?.addEventListener('touchmove', stop, opts)
    return () => {
      document.body.classList.remove('no-scroll')
      main?.removeEventListener('touchmove', stop, opts)
    }
  }, [])

  useEffect(() => {
    if (!crayonsOpen && !shareOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setCrayonsOpen(false); setShareOpen(false) } }
    const onPtr = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (t?.closest('.crayon-box, .crayon-toggle, .draw-share')) return
      setCrayonsOpen(false)
      setShareOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPtr)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPtr)
    }
  }, [crayonsOpen, shareOpen])

  const redraw = () => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const w = el.clientWidth || el.getBoundingClientRect().width
    const h = el.clientHeight || el.getBoundingClientRect().height
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, Math.max(1, w), Math.max(1, h))
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const s of strokes.current) {
      if (!s.pts.length) continue
      ctx.strokeStyle = s.color
      ctx.fillStyle = s.color
      ctx.lineWidth = s.size
      if (s.pts.length === 1) {
        ctx.beginPath()
        ctx.arc(s.pts[0].x * w, s.pts[0].y * h, s.size / 2, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      s.pts.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)))
      ctx.stroke()
    }
  }

  const fitCanvas = () => {
    const el = canvas.current
    const box = wrap.current
    if (!el || !box) return
    const w = Math.max(1, Math.floor(box.clientWidth))
    const h = Math.max(1, Math.floor(box.clientHeight))
    const dpr = window.devicePixelRatio || 1
    const bw = Math.max(1, Math.round(w * dpr))
    const bh = Math.max(1, Math.round(h * dpr))
    if (el.width !== bw || el.height !== bh) {
      el.width = bw
      el.height = bh
    }
    redraw()
  }

  useLayoutEffect(() => {
    fitCanvas()
    const box = wrap.current
    const ro = typeof ResizeObserver !== 'undefined' && box ? new ResizeObserver(() => fitCanvas()) : null
    if (box) ro?.observe(box)
    window.addEventListener('resize', fitCanvas)
    window.addEventListener('orientationchange', fitCanvas)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', fitCanvas)
      window.removeEventListener('orientationchange', fitCanvas)
    }
  }, [])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): InkPt => {
    const r = e.currentTarget.getBoundingClientRect()
    const w = r.width || 1
    const h = r.height || 1
    return { x: (e.clientX - r.left) / w, y: (e.clientY - r.top) / h }
  }
  const line = (p: InkPt) => {
    const cur = strokes.current[strokes.current.length - 1]
    if (!cur) return
    const a = last.current ?? p
    if (!cur.pts.length) cur.pts.push(a)
    cur.pts.push(p)
    last.current = p
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const w = el.clientWidth || el.getBoundingClientRect().width
    const h = el.clientHeight || el.getBoundingClientRect().height
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = cur.color
    ctx.fillStyle = cur.color
    ctx.lineWidth = cur.size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (cur.pts.length <= 2 && a.x === p.x && a.y === p.y) {
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, cur.size / 2, 0, Math.PI * 2)
      ctx.fill()
      return
    }
    ctx.beginPath()
    ctx.moveTo(a.x * w, a.y * h)
    ctx.lineTo(p.x * w, p.y * h)
    ctx.stroke()
  }
  const pointer = useInkPointer({
    onStart: (e) => {
      last.current = null
      strokes.current.push({ color, size, pts: [] })
      line(pos(e))
    },
    onMove: (e) => line(pos(e)),
    onEnd: () => { last.current = null },
  })

  const clear = () => { strokes.current = []; last.current = null; redraw() }

  const exportPng = async (kind: 'print' | 'share') => {
    const el = canvas.current
    if (!el) return
    setShareError('')
    setShareOpen(false)
    try {
      const blob = await flattenDrawing(el, bg)
      if (kind === 'print') printBlob(blob)
      else await shareOrSaveBlob(blob, drawingFileName())
    } catch (e) { setShareError((e as Error).message || 'Could not prepare the drawing.') }
  }

  const crayonBox = crayonsOpen ? createPortal(
    <div id="crayon-box" className="crayon-box" role="radiogroup" aria-label="Crayon color">
      <p className="crayon-box-title">Crayons</p>
      <div className="crayon-box-grid">
        {CRAYONS.map((c) => (
          <CrayonSwatch key={c.value} name={c.name} value={c.value} selected={color === c.value}
            onSelect={() => { setColor(c.value); setCrayonsOpen(false) }} />
        ))}
      </div>
    </div>,
    document.body,
  ) : null

  return (
    <div className="homework-draw">
      <h1 className="sr-only">Free drawing</h1>
      <p className="sr-only">A full-page canvas for schoolwork. Crayons, a worksheet photo and Clear are in the bar at the top.</p>
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onBack}>Weekly plan</button>
        <button type="button" className="btn small secondary crayon-toggle" aria-expanded={crayonsOpen}
          aria-controls="crayon-box" aria-haspopup="dialog" onClick={() => { setShareOpen(false); setCrayonsOpen((o) => !o) }}>
          <span className="crayon-toggle-tip" style={{ background: current.value }} aria-hidden="true" />
          Crayons
        </button>
        <label>Crayon size<input type="range" min={4} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label className="btn small secondary" style={{ flexDirection: 'row' }}>
          Take a photo<input type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo of the worksheet" onChange={useWorksheet} />
        </label>
        <label className="btn small secondary" style={{ flexDirection: 'row' }}>
          Choose a picture<input type="file" accept="image/*" hidden aria-label="Choose a worksheet picture" onChange={useWorksheet} />
        </label>
        <button type="button" className="btn small secondary" onClick={clear}>Clear</button>
        {bg && <button type="button" className="btn small secondary" onClick={() => setBg(null)}>Remove photo</button>}
        {parent && (
          <div className="draw-share">
            <button type="button" className="btn small secondary" aria-haspopup="menu" aria-expanded={shareOpen}
              onClick={() => { setCrayonsOpen(false); setShareOpen((o) => !o) }}>Print or share</button>
            {shareOpen && (
              <div className="draw-share-menu" role="menu" aria-label="Print or share">
                <button type="button" role="menuitem" onClick={() => exportPng('print')}>Print</button>
                <button type="button" role="menuitem" onClick={() => exportPng('share')}>Share or save</button>
              </div>
            )}
          </div>
        )}
      </TopBarTools>
      {crayonBox}
      {shareError && <p role="alert" className="sr-only">{shareError}</p>}
      <InkRegion label="Homework writing area">
        <div ref={wrap} className="homework-wrap" style={{ backgroundImage: bg ? `url(${bg})` : undefined }}>
          <canvas ref={canvas} className="homework-canvas" aria-label="Homework drawing space" role="img" {...pointer} />
        </div>
      </InkRegion>
    </div>
  )
}
