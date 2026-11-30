import { useEffect, useMemo, useState } from 'react'
import { TopBarTools } from '../TopBar'
import { InkRegion } from '../InkRegion'
import { LetterTracer } from '../LetterTracer'
import { SignPlayer } from '../SignPlayer'
import { speak } from '../../lib/board/speech'
import { letterPraise } from '../../lib/trace/praise'
import { SEED_PHRASES } from '../../lib/phrases/phrases'
import type { ClassroomBackend } from '../../lib/classroom/backend'
import type { Activity, ChildProgress, Outcome, RosterStudent } from '../../lib/classroom/types'
import { StudentPhoto } from './StudentPhoto'

const SIGN_WORDS = ['HELLO', 'MORE', 'PLAY', 'THANK YOU', 'HELP']
const DEFAULT_WORDS = ['CAT', 'DOG', 'MOM', 'YES']

/** One child's turn at the big screen: tracing, signs, phrases; the teacher marks each one. */
export function DemoSession({ student, backend, onDone }: { student: RosterStudent; backend: ClassroomBackend; onDone: () => void }) {
  const [progress, setProgress] = useState<ChildProgress | null>(null)
  const [activity, setActivity] = useState<Activity>('tracing')
  const [items, setItems] = useState<string[]>([])
  const [logged, setLogged] = useState<{ activity: Activity; outcome: Outcome }[]>([])
  const [error, setError] = useState('')
  const [celebrate, setCelebrate] = useState(false)

  useEffect(() => { backend.childProgress(student).then(setProgress).catch(() => setProgress(null)) }, [backend, student])

  const word = useMemo(() => (progress?.words.length ? progress.words[progress.words.length - 1] : DEFAULT_WORDS[student.displayName.length % DEFAULT_WORDS.length]), [progress, student])
  const [letterIdx, setLetterIdx] = useState(0)
  const [signIdx, setSignIdx] = useState(0)
  const letters = word.replace(/[^A-Z]/g, '').split('')

  const switchTo = (a: Activity) => { setActivity(a); setItems([]); setLetterIdx(0); setSignIdx(0) }
  const mark = async (outcome: Outcome) => {
    setError('')
    const tried = items.length ? items : activity === 'tracing' ? [word] : activity === 'signs' ? [SIGN_WORDS[signIdx]] : []
    try {
      await backend.logDemo({ classroomId: student.classroomId, childId: student.childId, activity, items: tried, outcome })
      setLogged((l) => [...l, { activity, outcome }])
      speak(outcome === 'success' ? `Great ${activity === 'phrases' ? 'talking' : activity === 'signs' ? 'signing' : 'tracing'}, ${student.displayName}!` : `Nice try, ${student.displayName}. We'll practice together.`)
      setItems([])
    } catch (e) { setError((e as Error).message) }
  }
  const finish = () => {
    setCelebrate(true)
    speak(`Done! Great job, ${student.displayName}!`)
    setTimeout(onDone, 2500)
  }

  if (celebrate) return (
    <div className="bigscreen-celebrate" role="status" aria-live="assertive">
      <StudentPhoto student={student} backend={backend} size="clamp(140px, 18vw, 320px)" />
      <h1>Done, great job, {student.displayName}!</h1>
    </div>
  )

  return (
    <div className="stack demo-session">
      <TopBarTools>
        <div className="row" role="group" aria-label="Activity">
          {(['tracing', 'signs', 'phrases'] as Activity[]).map((a) => (
            <button key={a} type="button" className={`btn big ${activity === a ? '' : 'secondary'}`} aria-pressed={activity === a} onClick={() => switchTo(a)}>
              {a === 'tracing' ? '✏️ Tracing' : a === 'signs' ? '🤟 Signs' : '💬 Phrases'}
            </button>
          ))}
        </div>
        {activity === 'signs' && <button type="button" className="btn big secondary" onClick={() => setSignIdx((i) => (i + 1) % SIGN_WORDS.length)}>Next sign</button>}
        <span className="toolbar-gap" />
        <button type="button" className="btn big" onClick={() => mark('success')}>⭐ Did it!</button>
        <button type="button" className="btn big secondary" onClick={() => mark('needs-help')}>Needs help</button>
        <button type="button" className="btn big coral" onClick={finish}>Done, great job!</button>
      </TopBarTools>

      <div className="session-head">
        <StudentPhoto student={student} backend={backend} size="clamp(72px, 7vw, 140px)" />
        <div>
          <h1>{student.displayName}'s turn</h1>
          {progress && <p className="muted">Traced {progress.lettersTraced} letters and {progress.wordsTraced} words so far{progress.words.length ? ` (${progress.words.slice(-4).join(', ')})` : ''}. Turns this week: {progress.demosThisWeek}.</p>}
          {logged.length > 0 && <p className="muted" aria-live="polite">Logged: {logged.map((l) => `${l.activity} ${l.outcome === 'success' ? '⭐' : '(needs help)'}`).join(' · ')}</p>}
          {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 800 }}>{error}</p>}
        </div>
      </div>

      {activity === 'tracing' && (
        <div className="trace-layout bigscreen-trace">
          <InkRegion label={`Tracing area for ${student.displayName}`}>
            {letterIdx < letters.length
              ? <LetterTracer key={`${word}-${letterIdx}`} char={letters[letterIdx]} onComplete={() => {
                  const l = letters[letterIdx]
                  setItems((it) => [...it, l])
                  speak(letterPraise(l, letterIdx), { onEnd: () => setLetterIdx((i) => i + 1) })
                }} />
              : <div className="letter-card"><span className="letter">{word}</span><p>You traced {word}!</p></div>}
          </InkRegion>
          <div className="card stack">
            <h2>Trace {word}</h2>
            <p className="word-progress">{letters.map((l, k) => <span key={k} className={k < letterIdx ? 'done' : k === letterIdx ? 'now' : ''}>{l}</span>)}</p>
          </div>
        </div>
      )}

      {activity === 'signs' && (
        <div className="card stack" style={{ maxWidth: 900 }}>
          <h2>Show the sign for “{SIGN_WORDS[signIdx].toLowerCase()}”</h2>
          <SignPlayer key={signIdx} text={SIGN_WORDS[signIdx].toLowerCase()} onDone={() => setItems((it) => (it.includes(SIGN_WORDS[signIdx]) ? it : [...it, SIGN_WORDS[signIdx]]))} />
        </div>
      )}

      {activity === 'phrases' && (
        <div className="phrase-grid bigscreen-phrases" role="list" aria-label="Phrases to show">
          {SEED_PHRASES.slice(0, 8).map((p) => (
            <div role="listitem" key={p}>
              <button type="button" className="phrase-btn" style={{ width: '100%' }} onClick={() => { speak(p); setItems((it) => (it.includes(p) ? it : [...it, p])) }}>{p}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
