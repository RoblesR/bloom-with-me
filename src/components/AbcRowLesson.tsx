import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBarTools } from './TopBar'
import { InkRegion } from './InkRegion'
import { WordTraceLine } from './WordTraceLine'
import { FlipCard } from './FlipCard'
import { AvatarSoon } from './AvatarSoon'
import { AvatarFace } from './AvatarFace'
import { ABC_CAPITALS, abcLetterOf, groupAbcRows, rowIndexOfLetter } from '../lib/lessons/abcRows'
import { useAbcRowSize } from '../lib/lessons/useAbcRowSize'
import { defaultSignSource, planFingerspell } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { DEFAULT_AVATAR_ID, effectiveAvatarId, useChosenAvatarId } from '../lib/sign/avatarChoice'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { letterColor, LETTER_PENDING } from '../lib/trace/letterColors'

/** Pause on the finished row before the next row pops up (the letters INSIDE a row never wait). */
export const ABC_ROW_DONE_MS = 1200

/** The ASL fingerspelled clip for one capital letter, performed by the student's chosen avatar when there is one. */
function useLetterClip(letter: string | null): { clip: SignClip | null; avatarId: string } {
  const { child } = useCurrentChild()
  const chosen = useChosenAvatarId(child?.id)
  const [clip, setClip] = useState<SignClip | null>(null)
  useEffect(() => {
    let alive = true
    setClip(null)
    if (!letter) return
    ;(async () => {
      const avatarId = await effectiveAvatarId(child?.id).catch(() => undefined)
      const plan = await planFingerspell(letter, defaultSignSource(), 'ASL', { avatarId })
      const it = plan.items[0]
      const c = it?.type === 'clip' ? it.clip : it?.type === 'fingerspell' ? it.letters[0]?.clip ?? null : null
      if (alive) setClip(c ?? null)
    })().catch(() => {})
    return () => { alive = false }
  }, [letter, child?.id, chosen])
  return { clip, avatarId: chosen ?? DEFAULT_AVATAR_ID }
}

function LetterSign({ letter, clip, avatarId }: { letter: string; clip: SignClip | null; avatarId: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  if (clip && clip.kind !== 'diagram') {
    const video = (
      <video key={`${letter}-${clip.videoUrl}`} ref={ref} src={clip.videoUrl} autoPlay muted playsInline loop data-testid="abc-letter-clip"
        data-letter={letter} className={clip.avatar ? 'avatar-hand-zoom' : undefined}
        onLoadedMetadata={(e) => { if (clip.startSec != null) e.currentTarget.currentTime = clip.startSec }}
        aria-label={`Fingerspelling ${letter}, by ${clip.signer}`} />
    )
    if (clip.avatar && !clip.avatar.showsHead) {
      return <div className="stack avatar-sign-stack"><AvatarFace avatarId={avatarId} word={letter} /><div className="avatar-sign-hand">{video}</div></div>
    }
    return video
  }
  if (clip) return <figure className="letter-card" style={{ margin: 0 }}><img src={clip.videoUrl} alt={`Handshape diagram for the letter ${letter}`} style={{ maxHeight: 220 }} /></figure>
  return <AvatarSoon word={letter} avatarId={avatarId} fill />
}

function LetterCard({ letter, row }: { letter: string; row: string[] }) {
  return (
    <svg viewBox="0 0 120 120" width={160} height={160} role="img" aria-label={`Letter ${letter}`} data-testid="abc-letter-card">
      <rect x="6" y="6" width="108" height="108" rx="18" fill="#FFFDF8" stroke="#C8922A" strokeWidth="5" />
      <text x="60" y="76" textAnchor="middle" fontFamily="'Andika', 'Comic Sans MS', sans-serif" fontSize="66" fontWeight="700" fill="#1E4A32">{letter}</text>
      <text x="60" y="100" textAnchor="middle" fontFamily="'Andika', 'Comic Sans MS', sans-serif" fontSize="15" fontWeight="700" fill="#C4473A" data-testid="abc-card-row">{row.join(' ')}</text>
    </svg>
  )
}

export interface AbcRowLessonProps {
  /** Letters to practice, in alphabet order (default A–Z). Homework passes today's letters. */
  letters?: readonly string[]
  /** Letter to start on (e.g. 'Mm' or 'M'): opens its row with that letter active. */
  start?: string
  title?: string
  backTo?: string
  /** A letter was finished (for progress records). */
  onLetterDone?: (letter: string) => void
  /** Every letter is finished. */
  onAllDone?: () => void
  /** Leave the ABC rows (Skip on the last row, or the button on the finished screen). */
  onNext?: () => void
  nextLabel?: string
}

/**
 * ABC rows: the lined tracing paper holds a whole row of letters (e.g. A B C D). The child traces the active letter (gold
 * start dot and arrow) and moves straight on to the next letter of the same row; finished letters stay filled. The cartoon
 * boy signs the letter that is active right now. After the row's last letter, the next row pops up.
 */
export function AbcRowLesson({ letters = ABC_CAPITALS, start, title, backTo, onLetterDone, onAllDone, onNext, nextLabel }: AbcRowLessonProps) {
  const size = useAbcRowSize()
  const rows = useMemo(() => groupAbcRows(letters, size), [letters, size])
  const startLetter = (start && abcLetterOf(start)) || letters[0] || 'A'
  const [letter, setLetter] = useState(startLetter)
  const [done, setDone] = useState<Set<string>>(() => new Set())
  const [rowDone, setRowDone] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const [retry, setRetry] = useState(0)
  /** True right after a letter was finished: the card and signer stay on that letter until the child picks another one. */
  const [waiting, setWaiting] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const doneRef = useRef(done)
  doneRef.current = done

  // Turned the device: rows regroup; keep the current letter, and if it is already done move to the next unfinished one.
  useEffect(() => {
    if (allDone || waiting) return
    if (done.has(letter)) {
      const next = letters.find((l) => !done.has(l))
      if (next) { setLetter(next); setRowDone(false) }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // A new start letter (e.g. another letter picked in the word picker) jumps straight to that letter.
  const seenStart = useRef(start)
  useEffect(() => {
    if (start === seenStart.current) return
    seenStart.current = start
    const next = start ? abcLetterOf(start) : null
    if (!next) return
    window.clearTimeout(timer.current)
    const d = new Set(doneRef.current); d.delete(next)
    doneRef.current = d
    setDone(d)
    setAllDone(false); setRowDone(false); setWaiting(false)
    setLetter(next)
    setRetry((n) => n + 1)
  }, [start])

  /**
   * Tap (or a stroke started) on any letter of the row: make it the active letter, shown on the card and signed,
   * ready to trace (even if it was already done). It stays shown after it is finished.
   */
  const selectLetter = (slotIndex: number) => {
    const target = row[slotIndex]
    if (!target) return
    window.clearTimeout(timer.current)
    const d = new Set(doneRef.current); d.delete(target)
    doneRef.current = d
    setDone(d)
    setAllDone(false); setRowDone(false); setWaiting(false)
    setLetter(target)
    setRetry((n) => n + 1)
  }

  const rowIdx = rowIndexOfLetter(rows, letter)
  const row = rows[rowIdx] ?? [letter]
  const index = Math.max(0, row.indexOf(letter))
  const { clip, avatarId } = useLetterClip(allDone ? null : letter)

  const advanceRow = useCallback(() => {
    window.clearTimeout(timer.current)
    const d = doneRef.current
    // Next row after this one (e.g. K–O -> P), else any earlier unfinished letter, else finished.
    const idx = rowIndexOfLetter(rows, letter)
    const next = rows.slice(idx + 1).flat().find((l) => !d.has(l)) ?? letters.find((l) => !d.has(l))
    setRowDone(false); setWaiting(false)
    if (next) setLetter(next)
    else { setAllDone(true); onAllDone?.() }
  }, [letters, onAllDone, rows, letter])

  const finished = () => {
    if (rowDone || allDone) return
    onLetterDone?.(letter)
    const d = new Set(doneRef.current); d.add(letter)
    doneRef.current = d
    setDone(d)
    // Stay on the letter just written (card + signer) until the child taps or starts another letter of the row.
    if (!row.every((l) => d.has(l))) { setWaiting(true); return }
    setWaiting(false)
    setRowDone(true)
    if (letters.every((l) => d.has(l))) {
      timer.current = window.setTimeout(() => { setAllDone(true); onAllDone?.() }, ABC_ROW_DONE_MS)
    } else {
      timer.current = window.setTimeout(advanceRow, ABC_ROW_DONE_MS)
    }
  }

  const skip = () => {
    window.clearTimeout(timer.current)
    if (allDone) { onNext?.(); return }
    // Skip the rest of this row and go to the next row (or finish).
    const d = new Set(doneRef.current); row.forEach((l) => d.add(l))
    doneRef.current = d
    setDone(d)
    const next = letters.find((l) => !d.has(l))
    setRowDone(false); setWaiting(false)
    if (next) setLetter(next)
    else if (onNext) onNext()
    else { setAllDone(true); onAllDone?.() }
  }

  const traceAgain = () => {
    window.clearTimeout(timer.current)
    const d = new Set(doneRef.current); row.forEach((l) => d.delete(l))
    doneRef.current = d
    setDone(d)
    setAllDone(false); setRowDone(false); setWaiting(false)
    setLetter(row[0])
    setRetry((n) => n + 1)
  }

  const idle = allDone || rowDone || waiting
  const lineIndex = idle ? row.length : index
  // Hint: gold dot + arrow on the next unfinished letter of the row while waiting for the child to pick one.
  const at = row.indexOf(letter)
  const hintLetter = waiting && !rowDone && !allDone
    ? (row.slice(at + 1).find((l) => !done.has(l)) ?? row.slice(0, at).find((l) => !done.has(l)))
    : undefined
  const guideIndex = hintLetter ? row.indexOf(hintLetter) : undefined
  const rowText = row.join('')

  return (
    <div className="wordloop abc-rows" data-phase={allDone ? 'done' : 'trace'} data-testid="abc-rows" data-row={row.join(' ')} data-letter={allDone ? '' : letter}>
      <TopBarTools>
        {backTo && <Link to={backTo} className="wordloop-back" aria-label="Back">←</Link>}
        <p className="lesson-title">{title?.trim() || 'ABC letters'}</p>
        <button type="button" className="btn small secondary" onClick={traceAgain}>Trace again</button>
      </TopBarTools>
      <div className="wordloop-top">
        <FlipCard text={letter} className="flip-word-card">
          <article className="word-card" aria-label={`Letter ${letter}`}>
            <span className="word-card-art" data-testid="word-card-art"><LetterCard letter={allDone ? row[row.length - 1] : letter} row={row} /></span>
            <p className="word-progress" aria-label={`Row ${row.join(' ')}`} data-testid="abc-row-progress">
              {row.map((l, k) => {
                const now = !allDone && !rowDone && k === index
                return (
                  <button type="button" key={l} className={"abc-row-pick " + (now ? "now" : done.has(l) ? "done" : "pending")}
                    aria-label={"Trace the letter " + l} aria-current={now ? "true" : undefined}
                    onClick={() => selectLetter(k)}
                    style={{ color: done.has(l) || now ? letterColor(l, k, rowText) : LETTER_PENDING }}>{l}</button>
                )
              })}
            </p>
          </article>
        </FlipCard>
        <section className="sign-panel" aria-label="Sign panel">
          <div className="sign-stage-wrap">
            <div className="sign-stage" aria-live="polite" data-testid="sign-stage">
              {allDone ? <AvatarSoon word={letter} avatarId={avatarId} fill /> : <LetterSign letter={letter} clip={clip} avatarId={avatarId} />}
            </div>
          </div>
          {(onNext || !allDone) && <button type="button" className="btn small skip-next" data-testid="skip-next" onClick={skip}>Skip →</button>}
          {allDone && (
            <div className="word-complete stack" data-testid="word-complete">
              <p className="phrase-text" role="status">Great job, you traced the letters {letters.join(' ')}!</p>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn secondary" onClick={traceAgain}>↻ Trace again</button>
                {onNext && <button type="button" className="btn" onClick={onNext}>{nextLabel ?? 'Next'} →</button>}
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="trace-section">
        <div className="trace-section-bar">
          <p className="trace-label">{allDone ? 'All done!' : rowDone ? `Great job writing ${row.join(' ')}!` : 'Trace the letters:'}</p>
          {!allDone && !rowDone && <p className="muted small-print">{waiting
              ? "Great job writing " + letter + "! Now tap or trace any letter in this row."
              : "Letter " + letter + ", " + (index + 1) + " of " + row.length + " in this row. Start at the gold dot and follow the arrow."}</p>}
          {!allDone && !rowDone && (
            <button type="button" className="btn retry-letter" onClick={() => setRetry((n) => n + 1)} aria-label={`Try the letter ${letter} again`}>↺ Try this letter again</button>
          )}
          {rowDone && !allDone && <button type="button" className="btn small" onClick={advanceRow}>Next row →</button>}
        </div>
        <InkRegion label={`Tracing area for the letters ${row.join(' ')}`}>
          <WordTraceLine word={rowText} letters={row} index={lineIndex}
            doneFlags={row.map((l) => done.has(l))} resetSignal={retry} onComplete={finished}
            onSelectLetter={selectLetter} guideIndex={guideIndex} />
        </InkRegion>
      </div>
    </div>
  )
}
