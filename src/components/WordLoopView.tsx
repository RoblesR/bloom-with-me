import { PublishToSharedButton } from './SharedCards'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBarTools } from './TopBar'
import { InkRegion } from './InkRegion'
import { WordTraceLine } from './WordTraceLine'
import { WordPicture } from './WordPicture'
import { wordAnimationKeys } from './CelebrationAnimation'
import { CelebrationOverlay } from './CelebrationOverlay'
import { CardDance } from './CardDance'
import { hasCardDance } from '../lib/cards/cardAnimations'
import { DefinitionEditor, FlipCard } from './FlipCard'
import { WordAnimationControls } from './WordAnimationControls'
import { I18N_TEXTS, useWordLoop, type PanelView, type UseWordLoopOptions } from '../lib/wordloop/useWordLoop'
import type { LoopState } from '../lib/wordloop/wordLoop'
import { loadSettings } from '../lib/settings'
import { fingerspellLetterRate } from '../lib/sign/steps'
import { useLanguages } from '../lib/i18n/langPrefs'
import { KID_RATE, speakChain } from '../lib/i18n/voice'
import { LANGUAGES, isLangCode, signLanguageOf, type SignLanguageCode } from '../lib/i18n/languages'
import { letterColor, LETTER_PENDING } from '../lib/trace/letterColors'
import { useSession } from '../lib/auth/Session'
import { SignClipDialog } from './SignClipDialog'
import { AvatarSoon } from './AvatarSoon'
import { AvatarSpeaking } from './AvatarSpeaking'
import { AvatarFace } from './AvatarFace'
import { GrownUpGate } from './GrownUpGate'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useChosenAvatarId } from '../lib/sign/avatarChoice'
import { takeClipResume } from '../lib/sign/clipAccess'
import { DEFAULT_AVATAR_ID } from '../lib/sign/avatarChoice'
import { avatarClipNeedsFace } from '../lib/sign/avatarPlayback'
import { CardPictureControls, useGrownUpAccount } from './CardPictureControls'
import { abcPairLabel, isAbcPair } from '../lib/lessons/abc'
import { phrasePhotoKey, photoKey } from '../lib/board/plan'
import { pictogramFor } from '../lib/board/concepts'
import { setGateRequester, setGrownUpMode } from '../lib/board/boardAccess'

/** Which sign language is on the panel: always labeled, so an LSM gap is never mistaken for ASL. */
function SlBadge({ sl }: { sl: SignLanguageCode }) {
  return <span className="badge sl-badge" data-testid="sign-language">{sl}</span>
}

const PHASE_TEXT: Record<LoopState['phase'], string> = {
  trace: 'Trace each letter', fingerspell: 'Watch the fingerspelling', praise: 'Great job!', sign: 'Now the sign for the word', say: 'Say it!', done: 'All done!',
}

/** Lesson title comes from the weekly subject when provided; otherwise a short Sign & Trace label. */
export function lessonHeading(_word: string, lessonTitle?: string): string {
  return lessonTitle?.trim() || 'Sign & Trace'
}

function Media(props: { view: PanelView & { canAdd?: boolean }; speed: number; onEnded: () => void; avatarId?: string; word?: string; phase?: string }) {
  const { view, avatarId, word } = props
  if ((view.kind === 'letter' || view.kind === 'word') && 'clip' in view && avatarClipNeedsFace(view.clip)) {
    // Hand close-up clip: keep THIS avatar's face on screen with their own hand. Never swap in another signer.
    const faceId = view.clip?.avatar?.avatarId ?? avatarId ?? DEFAULT_AVATAR_ID
    return <div className="stack avatar-sign-stack"><AvatarFace avatarId={faceId} word={word} /><div className="avatar-sign-hand"><SlBadge sl={view.signLanguage} /><MediaInner {...props} /></div></div>
  }
  if (view.kind === 'letter' || view.kind === 'word' || view.kind === 'word-missing') {
    const showsHead = (view.kind === 'letter' || view.kind === 'word') && 'clip' in view && !!view.clip && view.clip.kind !== 'diagram' && !!view.clip.avatar?.showsHead
    return <div className={showsHead ? 'stack avatar-shows-head' : 'stack'} style={{ gap: '.4rem', alignItems: 'center' }}><SlBadge sl={view.signLanguage} /><MediaInner {...props} /></div>
  }
  return <MediaInner {...props} />
}

/** A signer clip with no progress for this long is treated as ended, so a stalled video can never trap the lesson. */
export const STALL_MS = 8000

function MediaInner({ view, speed, onEnded, avatarId, word, phase }: { view: PanelView & { canAdd?: boolean }; speed: number; onEnded: () => void; avatarId?: string; word?: string; phase?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  // End-of-word fingerspelling pass: medium pace (each letter clip about 1 s). Letter signs answered while tracing keep the chosen speed.
  const medium = phase === 'fingerspell' && view.kind === 'letter'
  const rateFor = (v: HTMLVideoElement) => (medium ? fingerspellLetterRate(v.duration, speed) : speed)
  useEffect(() => { if (ref.current) ref.current.playbackRate = rateFor(ref.current) }, [view, speed, medium])
  // A clip that never loads, never starts (autoplay refused) or freezes must not hold the lesson: no progress for STALL_MS = it has "ended".
  const clipUrl = view.kind === 'word' ? view.clip.videoUrl : view.kind === 'letter' && view.clip && view.clip.kind !== 'diagram' ? view.clip.videoUrl : ''
  useEffect(() => {
    const v = ref.current
    if (!clipUrl || !v) return
    let t = window.setTimeout(onEnded, STALL_MS)
    const bump = () => { window.clearTimeout(t); t = window.setTimeout(onEnded, STALL_MS) }
    const stop = () => window.clearTimeout(t)
    v.addEventListener('timeupdate', bump); v.addEventListener('playing', bump); v.addEventListener('loadedmetadata', bump)
    v.addEventListener('ended', stop)
    return () => { window.clearTimeout(t); v.removeEventListener('timeupdate', bump); v.removeEventListener('playing', bump); v.removeEventListener('loadedmetadata', bump); v.removeEventListener('ended', stop) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipUrl, view])
  if (view.kind === 'letter') {
    const { clip, letter } = view
    if (clip && clip.kind !== 'diagram') return (
      <video key={`l${view.index}`} ref={ref} src={clip.videoUrl} autoPlay muted playsInline data-testid="letter-clip" className={clip.avatar ? 'avatar-hand-zoom' : undefined}
        onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rateFor(e.currentTarget); if (clip.startSec != null) e.currentTarget.currentTime = clip.startSec }}
        onTimeUpdate={(e) => { if (clip.endSec != null && e.currentTarget.currentTime >= clip.endSec) { e.currentTarget.pause(); onEnded() } }}
        onEnded={onEnded} onError={onEnded} aria-label={`Fingerspelling ${letter}, by ${clip.signer}`} />
    )
    if (clip) return (
      <figure className="letter-card" style={{ margin: 0 }}>
        <img src={clip.videoUrl} alt={`Handshape diagram for the letter ${letter}`} style={{ maxHeight: 220 }} />
        <figcaption className="badge">Still diagram · letter {letter} · by {clip.signer}</figcaption>
      </figure>
    )
    return (
      <div className="letter-card" role="img" aria-label={view.signLanguage === 'ASL' ? `Fingerspell letter ${letter}. Letter clip needed.` : `Fingerspell letter ${letter} in ${view.signLanguage}. ${view.signLanguage} letter clip not yet recorded.`}>
        <span className="letter">{letter}</span><span className="badge">{view.signLanguage === 'ASL' ? 'letter clip needed' : `${view.signLanguage} letter clip not yet recorded`}</span>
      </div>
    )
  }
  if (view.kind === 'word') return (
    <video key={`w${view.part}-${view.clip.videoUrl}`} ref={ref} src={view.clip.videoUrl} autoPlay muted playsInline data-testid="word-clip" className={view.clip.avatar ? 'avatar-hand-zoom' : undefined}
      onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; if (view.clip.startSec != null) e.currentTarget.currentTime = view.clip.startSec }}
      onTimeUpdate={(e) => { if (view.clip.endSec != null && e.currentTarget.currentTime >= view.clip.endSec) { e.currentTarget.pause(); onEnded() } }}
      onEnded={onEnded} onError={onEnded} aria-label={view.clip.avatar ? `Sign, performed by ${view.clip.signer}` : `Sign, by ${view.clip.signer}`} />
  )
  if (view.kind === 'word-missing') return (
    <div className="letter-card" role="img" aria-label={`${view.signLanguage} sign clip needed for ${view.word}`} data-testid="word-missing">
      <span className="badge">{view.signLanguage === 'ASL' ? 'sign clip needed' : `${view.signLanguage} clip not yet recorded`}</span>
      <AvatarSoon word={view.word} avatarId={view.avatarId ?? DEFAULT_AVATAR_ID} size={88} />
      <p style={{ margin: 0 }} data-testid="sign-coming-soon">Sign video coming soon.{view.canAdd && <> <Link to="/signs">Add a recorded clip</Link></>}</p>
      {view.avatarId && <Link className="small-print" to="/signers" data-testid="change-avatar-link">Change who signs</Link>}
    </div>
  )
  // The chosen avatar says it (a letter, praise, the word): the avatar fills the card with a speech bubble, not a black screen with a speaker icon.
  if (view.kind === 'speech') return <AvatarSpeaking text={view.text} lang={view.lang} avatarId={avatarId ?? DEFAULT_AVATAR_ID} word={word} caption={phase !== 'praise'} />
  // Before tracing (and whenever no sign is playing): the kid's avatar stands in the sign square beside the word card.
  return <AvatarSoon word={word} avatarId={avatarId ?? DEFAULT_AVATAR_ID} fill />
}

export interface WordLoopViewProps extends UseWordLoopOptions {
  word: string
  /** Region label for screen readers. */
  label?: string
  /** Optional back link, shown in the top bar when there is room. */
  backTo?: string
  /** e.g. "Week 1: Food — Sign & Trace", from the weekly lesson. */
  lessonTitle?: string
  /** Lesson flow: shows a big "Next word" button on the completion screen. */
  onNext?: () => void
  nextLabel?: string
  /** Daily-set flow: move on by itself once the word is done (celebration, then the signer), with no tap. A Skip/Next button is always there too. */
  autoNext?: boolean
}

/** The shared word experience: trace each letter, then fingerspell, praise, sign, say. */
/** The homework word's picture card: same photo key as its Talk board card, so a picture changed here shows there too. */
const wordPictureCard = (word: string) => ({ label: word.toLowerCase(), pictogram: pictogramFor(word), photoKey: phrasePhotoKey(word), legacyPhotoKey: `word-${photoKey(word)}` })

export const AUTO_NEXT_MS = 1800

export function WordLoopView({ word, label, backTo, lessonTitle, onNext, nextLabel, autoNext, ...opts }: WordLoopViewProps) {
  const { child: signChild } = useCurrentChild()
  const chosenAvatarId = useChosenAvatarId(opts.childId ?? signChild?.id)
  const loop = useWordLoop(word, { ...opts, childId: opts.childId ?? signChild?.id, praiseFirst: opts.praiseFirst ?? autoNext, onLetterTraced: (l, i) => { opts.onLetterTraced?.(l, i); if (i >= word.replace(/[^A-Za-z]/g, '').length - 1 && loadSettings().celebrateAnimations !== false) setCheerCount((n) => n + 1) } })
  const { state, view } = loop
  const { langs, active } = useLanguages()
  const [celebrating, setCelebrating] = useState(false)
  const [cheerCount, setCheerCount] = useState(0)
  const grownUpAccount = useGrownUpAccount()
  const [overlayOpen, setOverlayOpen] = useState(false)
  const onNextRef = useRef(onNext)
  onNextRef.current = onNext
  // Say the word once when the in-card celebration starts after the whole word is traced (uses the test speak hook if given).
  const speakRef = useRef(opts.speak)
  speakRef.current = opts.speak
  const activeRef = useRef(active)
  activeRef.current = active
  const langsRef = useRef(langs)
  langsRef.current = langs
  // Tapping / finishing a word says it in every language that's on, English first, then Spanish: each starts when the one before ended.
  const speakWord = useCallback((text: string) => {
    const on = langsRef.current.length ? langsRef.current : [activeRef.current]
    const custom = speakRef.current
    const list = on.flatMap((lang) => { const said = lang === 'en' ? text : I18N_TEXTS.say(text, lang); return said ? [{ text: said, lang }] : [] })
    if (custom) {
      void (async () => { for (const u of list) await new Promise<void>((resolve) => custom(u.text, KID_RATE, resolve, u.lang)) })()
      return
    }
    void speakChain(list, { rate: KID_RATE })
  }, [])
  const [editGate, setEditGate] = useState(false)
  const pendingEdit = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!grownUpAccount) return
    setGateRequester((then) => { pendingEdit.current = then; setEditGate(true) })
    return () => setGateRequester(null)
  }, [grownUpAccount])
  // Signers and admins (never kids, parents or signed-out visitors) can add or replace this word's clips.
  const { parent, isAdmin, isSigner } = useSession()
  const canEditClips = !!parent && (isAdmin || !!isSigner)
  const [clipOpen, setClipOpen] = useState(false)
  // Nobody signed in and no child picked on this device: a grown-up (behind a quick check) may contribute a clip.
  const { child } = useCurrentChild()
  const canContribute = !parent && !child
  const [gateOpen, setGateOpen] = useState(false)
  const [retryLetter, setRetryLetter] = useState(0)
  useEffect(() => { if (canEditClips && takeClipResume(word)) setClipOpen(true) }, [canEditClips, word])
  useEffect(() => {
    if (state?.phase !== 'praise') return
    if (loadSettings().celebrateAnimations === false) return
    setCelebrating(true)
    const t = window.setTimeout(() => setCelebrating(false), 1600)
    return () => { window.clearTimeout(t) }
  }, [state?.phase, state?.runs])
  // Daily-set flow: after the celebration and the signer have finished (phase 'done', first run), move on without a tap.
  useEffect(() => {
    if (!autoNext || state?.phase !== 'done' || state.runs !== 1 || overlayOpen) return
    const t = window.setTimeout(() => onNextRef.current?.(), AUTO_NEXT_MS)
    return () => window.clearTimeout(t)
  }, [autoNext, state?.phase, state?.runs, overlayOpen])
  const bilingual = langs.length > 1
  const lower = loadSettings().traceCase === 'lower'
  // Alphabet pair (Aa–Zz): keep each letter's own case, whatever the tracing-case setting says.
  const pair = isAbcPair(word)
  if (!state) return <p className="muted">Getting the word ready…</p>
  const { letters, phase, index } = state
  const tracing = phase === 'trace'
  const show = (l: string) => (pair || !lower ? l : l.toLowerCase())
  const shownLetters = letters.map(show)
  const title = lessonHeading(word, lessonTitle)
  const letterCls = (k: number) => tracing ? (k < index ? 'done' : k === index ? 'now' : 'pending') : phase === 'fingerspell' ? (k === index ? 'now spelling' : k < index ? 'done' : 'pending') : 'done'
  const letterStyle = (l: string, k: number) => {
    const pending = (tracing && k > index) || (phase === 'fingerspell' && k > index)
    return { color: pending ? LETTER_PENDING : letterColor(l, k, word) }
  }

  return (
   <>
    <div className="wordloop" data-phase={phase}>
      <TopBarTools>
        {backTo && <Link to={backTo} className="wordloop-back" aria-label="Back">←</Link>}
        <p className="lesson-title">{title}</p>
        <button type="button" className="btn small" onClick={loop.replay} disabled={tracing || state.traced < letters.length}
          aria-label={bilingual ? 'Replay in every language' : 'Replay'}>↻ Replay{bilingual ? ' (' + langs.map((l) => LANGUAGES[l].short).join(' + ') + ')' : ''}</button>
        <button type="button" className="btn small secondary" onClick={loop.restart}>Trace again</button>
        {phase === 'done' && bilingual && (
          <span className="row" role="group" aria-label="Again in one language" style={{ gap: '.4rem' }}>
            {langs.map((l) => (
              <button key={l} type="button" className={`btn small ${l === active ? '' : 'secondary'}`} aria-pressed={l === active}
                lang={l} onClick={() => loop.replayIn(l)}>↻ {LANGUAGES[l].nativeName}</button>
            ))}
          </span>
        )}
      </TopBarTools>
      <div className="wordloop-top">
        <FlipCard text={word} className="flip-word-card">
        <article className="word-card" aria-label={`Word ${word}`}>
          <span className={`word-card-art${celebrating ? ' is-celebrating' : ''}${hasCardDance(word) ? ' has-card-dance' : ''}`} data-testid="word-card-art" onClick={() => setCheerCount((n) => n + 1)}>
            <span className="celebrate-petals" aria-hidden="true" />
            <WordPicture word={word} size={160} />
            <CardDance word={word} trigger={cheerCount} />
          </span>
          <CelebrationOverlay keys={wordAnimationKeys(word)} word={word} trigger={cheerCount} speak={speakWord} onOpenChange={setOverlayOpen} />
          {editGate && grownUpAccount && (
            <GrownUpGate reason="To change this card" onCancel={() => { setEditGate(false); pendingEdit.current = null }} onPass={() => {
              setEditGate(false); setGrownUpMode(true)
              const fn = pendingEdit.current; pendingEdit.current = null; fn?.()
            }} />
          )}
          <p className="word-progress" aria-label={`${word}: ${PHASE_TEXT[phase]}`}>
            {letters.map((l, k) => (
              <span key={k} className={letterCls(k)} style={letterStyle(l, k)} aria-current={(tracing || phase === 'fingerspell') && k === index ? 'true' : undefined}>{show(l)}</span>
            ))}
          </p>
        </article>
        </FlipCard>
        <section className="sign-panel" aria-label="Sign panel">
          <div className={`sign-stage-wrap${canEditClips ? ' is-editable' : ''}`}>
            <div className="sign-stage" aria-live="polite" data-testid="sign-stage">
              <Media view={view.kind === 'word-missing' ? { ...view, canAdd: canEditClips } : view} speed={loop.speed} onEnded={loop.mediaEnded} avatarId={chosenAvatarId} word={word} phase={phase} />
            </div>
            {canContribute && (
              <button type="button" className="sign-stage-gate" data-testid="sign-contribute"
                aria-label={`Grown-ups: contribute a sign clip for ${word.toLowerCase()}`} onClick={() => setGateOpen(true)} />
            )}
            {canEditClips && (
              <button type="button" className="sign-stage-edit" data-testid="sign-edit"
                aria-label={`Add or replace the sign clip for ${word.toLowerCase()}`} onClick={() => setClipOpen(true)}>
                <span aria-hidden="true">✎ Clip</span>
              </button>
            )}
          </div>
          {onNext && phase !== 'done' && (
            <button type="button" className="btn small skip-next" data-testid="skip-next" onClick={onNext}>Skip →</button>
          )}
          {phase === 'done' && <p className="phrase-text">{word.charAt(0) + word.slice(1).toLowerCase()} ✓</p>}
          {phase === 'done' && (
            <div className="word-complete stack" data-testid="word-complete">
              <p className="phrase-text" role="status">Great job, you just spelled {pair ? abcPairLabel(word) : word.toLowerCase()}!</p>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn secondary" onClick={loop.replay}>↻ Watch the sign again</button>
                {onNext && <button type="button" className="btn" onClick={onNext}>{nextLabel ?? 'Next word'} →</button>}
              </div>
            </div>
          )}
          {!tracing && phase !== 'done' && isLangCode(state.lang) && bilingual && (
            <p className="muted small-print">Now: {LANGUAGES[state.lang].nativeName}{phase === 'fingerspell' || phase === 'sign' ? ` · ${signLanguageOf(state.lang)}` : ''}</p>
          )}
        </section>
      </div>
      <div className="trace-section">
        <div className="trace-section-bar">
          <p className="trace-label">{tracing ? (pair ? `Trace the letters:` : `Trace the word:`) : PHASE_TEXT[phase]}</p>
          {tracing && <p className="muted small-print">Letter {show(letters[index])}, {index + 1} of {letters.length}. Start at the gold dot and follow the arrow.</p>}
          {tracing && (
            <button type="button" className="btn retry-letter" disabled={state.announcing} onClick={() => setRetryLetter((n) => n + 1)}
              aria-label={`Try the letter ${show(letters[index])} again`}>↺ Try this letter again</button>
          )}
        </div>
        <InkRegion label={label ?? `Tracing area for ${word.toLowerCase()}`}>
          <WordTraceLine
            word={show(state.word)}
            letters={shownLetters}
            index={tracing ? index : letters.length}
            resetSignal={retryLetter}
            onComplete={loop.letterTraced} />
        </InkRegion>
      </div>
    </div>
      {gateOpen && canContribute && <GrownUpGate onCancel={() => setGateOpen(false)} onPass={() => { setGateOpen(false); setClipOpen(true) }} />}
      {clipOpen && (canEditClips || canContribute) && (
        <SignClipDialog word={word} signLanguage={'signLanguage' in view ? view.signLanguage : signLanguageOf(isLangCode(state.lang) ? state.lang : active)} onClose={() => setClipOpen(false)} />
      )}
      {grownUpAccount && (
        <div className="word-controls-below-trace" data-testid="below-trace-controls">
          <CardPictureControls card={wordPictureCard(word)} showAnimation={false} />
          <WordAnimationControls word={word} />
          <DefinitionEditor text={word} />
          <PublishToSharedButton word={word} />
        </div>
      )}
   </>
  )
}
