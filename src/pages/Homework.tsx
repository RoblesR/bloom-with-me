import { useEffect, useRef, useState } from 'react'
import { TopBarTools } from '../components/TopBar'
import { InkRegion } from '../components/InkRegion'
import { Pictogram } from '../components/Pictogram'
import { SignPanel } from '../components/SignPanel'
import { WordLoopView } from '../components/WordLoopView'
import { useInkPointer } from '../lib/ui/useInkPointer'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { recordTracing } from '../lib/progress/tracing'
import { useSession } from '../lib/auth/Session'
import { uid } from '../lib/storage/store'
import { sayPhrase } from '../lib/i18n/say'
import { detectLanguage, getLanguages, setActiveLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { signLanguageOf } from '../lib/i18n/languages'
import { loadSettings } from '../lib/settings'
import type { PictogramId } from '../lib/board/concepts'
import {
  CARD_LIBRARY, FRAMES, clearFamilyWeek, fillFrame, getProgress, getWeekPlan,
  lessonTitleOf, markCardDone, moveCard, saveFamilyWeek, saveOrgWeek,
  type LessonCard, type LessonSubject, type SubjectKind, type WeekPlan,
} from '../lib/lessons/lessons'

const COLORS = [
  { name: 'Forest', value: '#1E4A32' },
  { name: 'Coral', value: '#B84332' },
  { name: 'Gold', value: '#C8922A' },
  { name: 'Sage', value: '#6E8F62' },
]

type Mode = 'plan' | 'edit' | 'lesson' | 'word' | 'sentence' | 'draw'

/** Weekly 3-subject homework: sentence frames, vocab flashcards, whole-word trace, then the full sentence. Free drawing stays as a secondary tool. */
export function Homework() {
  const { child } = useCurrentChild()
  const { parent, isAdmin } = useSession()
  const [week, setWeek] = useState(1)
  const [plan, setPlan] = useState<WeekPlan | null>(null)
  const [done, setDone] = useState<string[]>([])
  const [mode, setMode] = useState<Mode>('plan')
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [card, setCard] = useState<LessonCard | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = async (w = week) => {
    const p = await getWeekPlan(w)
    setPlan(p)
    if (child) setDone((await getProgress(child.id, w)).done)
    else setDone([])
  }
  useEffect(() => { load(week) }, [week, child?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const subject = plan?.subjects.find((s) => s.id === subjectId) ?? null

  if (mode === 'word' && card && subject && plan) {
    return (
      <div className="stack">
        <TopBarTools>
          <button type="button" className="btn small secondary" onClick={() => setMode('lesson')}>Back to {subject.title}</button>
        </TopBarTools>
        <WordLoopView key={`${card.id}-${card.word}`} word={card.word} lessonTitle={lessonTitleOf(plan.week, subject)}
          onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
          onComplete={async (w, run) => {
            if (run === 1) recordTracing(child?.id, 'word', w)
            if (child) setDone((await markCardDone(child.id, plan.week, card.id)).done)
            setMode('sentence')
          }} />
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
              {c.photo ? <img src={c.photo} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 12 }} /> : <Pictogram id={c.pictogram} size={80} label="" />}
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

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h1>Weekly lessons</h1>
        <TopBarTools>
          <label className="row" style={{ flexDirection: 'row' }}>Week
            <input type="number" min={1} max={40} value={week} onChange={(e) => setWeek(Math.max(1, Number(e.target.value) || 1))} style={{ width: 64 }} />
          </label>
          {parent && <button type="button" className="btn small" onClick={() => setMode('edit')}>Edit this week</button>}
          <button type="button" className="btn small secondary" onClick={() => setMode('draw')}>Free drawing</button>
        </TopBarTools>
      </div>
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
                    c.photo
                      ? <img key={c.id} src={c.photo} alt="" width={40} height={40} style={{ borderRadius: 8, objectFit: 'cover' }} />
                      : <Pictogram key={c.id} id={c.pictogram} size={40} label="" />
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
          {card.photo ? <img src={card.photo} alt="" style={{ width: 200, height: 200, objectFit: 'cover', borderRadius: 24 }} /> : <Pictogram id={card.pictogram} size={200} label={card.word.toLowerCase()} />}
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
                {c.photo ? <img src={c.photo} alt="" width={48} height={48} style={{ borderRadius: 8, objectFit: 'cover' }} /> : <Pictogram id={c.pictogram} size={48} label="" />}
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
  const [word, setWord] = useState('')
  const [pic, setPic] = useState<PictogramId>(CARD_LIBRARY[subject.kind][0]?.pictogram ?? 'talk')
  const unused = CARD_LIBRARY[subject.kind].filter((c) => !subject.cards.some((x) => x.word === c.word))
  return (
    <div className="stack">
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
        <label className="btn small secondary">Photo
          <input type="file" accept="image/*" hidden onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const r = new FileReader()
            r.onload = () => {
              const w = word.toUpperCase().replace(/[^A-Z ]/g, '').trim() || 'PHOTO'
              onAdd({ id: uid('card_'), word: w, pictogram: pic, photo: String(r.result) })
              setWord('')
            }
            r.readAsDataURL(f)
          }} />
        </label>
        <button className="btn small" type="submit">Add card</button>
      </form>
    </div>
  )
}

function FreeDrawing({ onBack }: { onBack: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState(COLORS[0].value)
  const [size, setSize] = useState(10)
  const [bg, setBg] = useState<string | null>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const W = 1000, H = 700
  useEffect(() => () => { if (bg) URL.revokeObjectURL(bg) }, [bg])
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const line = (p: { x: number; y: number }) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath()
    const a = last.current ?? p
    ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y); ctx.stroke()
    last.current = p
  }
  const pointer = useInkPointer({
    onStart: (e) => { last.current = null; line(pos(e)) },
    onMove: (e) => line(pos(e)),
    onEnd: () => { last.current = null },
  })
  return (
    <div className="stack">
      <h1>Free drawing</h1>
      <p className="muted small-print">A canvas for schoolwork. Crayons, a worksheet photo and Clear are in the bar at the top.</p>
      <TopBarTools>
        <button type="button" className="btn small secondary" onClick={onBack}>Weekly plan</button>
        <div className="row" role="radiogroup" aria-label="Crayon color">
          {COLORS.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={color === c.value} aria-label={c.name} className="btn small"
              style={{ background: c.value, borderColor: color === c.value ? 'var(--gold)' : c.value, borderWidth: color === c.value ? 5 : 3 }} onClick={() => setColor(c.value)} />
          ))}
        </div>
        <label>Crayon size<input type="range" min={4} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label className="btn small secondary" style={{ flexDirection: 'row' }}>
          Worksheet photo<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setBg(URL.createObjectURL(f)) }} />
        </label>
        <button type="button" className="btn small secondary" onClick={() => canvas.current?.getContext('2d')?.clearRect(0, 0, W, H)}>Clear</button>
        {bg && <button type="button" className="btn small secondary" onClick={() => setBg(null)}>Remove photo</button>}
      </TopBarTools>
      <InkRegion label="Homework writing area">
        <div className="homework-wrap" style={{ backgroundImage: bg ? `url(${bg})` : undefined }}>
          <canvas ref={canvas} width={W} height={H} className="homework-canvas" aria-label="Homework drawing space" role="img" {...pointer} />
        </div>
      </InkRegion>
    </div>
  )
}

