import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { familyClipVersion, onFamilyClipsChange } from '../lib/sign/familyClips'
import { Link } from 'react-router-dom'
import { defaultSignSource, planFingerspell, planSigns, type SignPlan } from '../lib/sign/signSource'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { avatarChoiceVersion, effectiveAvatarId, onAvatarChoiceChange } from '../lib/sign/avatarChoice'
import { DEFAULT_SIGN_LANGUAGE, type SignLanguageCode } from '../lib/i18n/languages'
import { AvatarSoon } from './AvatarSoon'
import { AvatarFace } from './AvatarFace'
import { DEFAULT_AVATAR_ID } from '../lib/sign/avatarChoice'
import { avatarClipNeedsFace } from '../lib/sign/avatarPlayback'
import { LETTER_CARD_MS, loadSpeed, saveSpeed, SPEEDS, toSteps, type PlaybackStep, type SignSpeed } from '../lib/sign/steps'

export interface SignPlayerProps {
  /** English phrase, converted to gloss and resolved to real clips. */
  text: string
  nonce?: number
  onDone?: () => void
  compact?: boolean
  /** 'fingerspell' spells `text` letter by letter instead of signing it. */
  mode?: 'phrase' | 'fingerspell'
  /** Which sign language's library to play from (default ASL). Never mixed with another. */
  signLanguage?: SignLanguageCode
}

/**
 * Plays real recorded sign clips back-to-back. When a clip is missing it says so
 * and fingerspells instead. It never substitutes generated or fake signing.
 */
export function SignPlayer({ text, nonce = 0, onDone, compact = false, mode = 'phrase', signLanguage = DEFAULT_SIGN_LANGUAGE }: SignPlayerProps) {
  const [plan, setPlan] = useState<SignPlan | null>(null)
  const [avatarId, setAvatarId] = useState<string>(DEFAULT_AVATAR_ID)
  const [steps, setSteps] = useState<PlaybackStep[]>([])
  const [idx, setIdx] = useState(0)
  const [speed, setSpeed] = useState<SignSpeed>(loadSpeed)
  const video = useRef<HTMLVideoElement>(null)
  const familyV = useSyncExternalStore(onFamilyClipsChange, familyClipVersion, familyClipVersion)
  // The student's chosen avatar (changing it re-plans the signs).
  const { child } = useCurrentChild()
  const childId = child?.id
  const avatarV = useSyncExternalStore(onAvatarChoiceChange, avatarChoiceVersion, avatarChoiceVersion)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    let alive = true
    const make = mode === 'fingerspell' ? planFingerspell : planSigns
    ;effectiveAvatarId(childId).catch(() => undefined)
      .then((avatarId) => { if (alive) setAvatarId(avatarId ?? DEFAULT_AVATAR_ID); return make(text, defaultSignSource(), signLanguage, { avatarId }) }).then((p) => {
      if (!alive) return
      setPlan(p)
      setSteps(toSteps(p.items))
      setIdx(0)
    })
    return () => { alive = false }
  }, [text, nonce, mode, signLanguage, familyV, childId, avatarV])

  const step = steps[idx]
  const next = () => setIdx((i) => {
    const n = i + 1
    if (n >= steps.length) doneRef.current?.()
    return n
  })

  useEffect(() => {
    if (!step) return
    if (step.kind === 'letter' || step.kind === 'diagram' || step.kind === 'missing') {
      const t = setTimeout(next, (step.kind === 'missing' ? 2 * LETTER_CARD_MS : LETTER_CARD_MS) / speed)
      return () => clearTimeout(t)
    }
    if (video.current) video.current.playbackRate = speed
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, speed])

  if (!plan) return <p className="muted">Finding signs…</p>

  // A single typed letter keeps its fingerspelled letter clip. A word (or phrase) with no word sign clip at all shows the
  // kid's avatar as a still picture ("Sign coming soon") in the sign square, instead of fingerspelling the word.
  const singleLetter = mode === 'phrase' && signLanguage === DEFAULT_SIGN_LANGUAGE && /^[A-Za-z][.!?]?$/.test(text.trim())
  const avatarStandsIn = mode === 'phrase' && !singleLetter && plan.items.length > 0 && !plan.items.some((i) => i.type === 'clip')
  if (avatarStandsIn) return (
    <div className="stack sign-player" style={{ gap: '.6rem' }}>
      <div className="sign-stage sign-stage-avatar" aria-live="polite" data-testid="sign-avatar-standin">
        <AvatarSoon word={text} avatarId={avatarId} fill />
      </div>
      {plan.refused.some((r) => r.reason === 'unverified') && (
        <p className="muted small-print">
          Waiting for Deaf review: {[...new Set(plan.refused.filter((r) => r.reason === 'unverified').map((r) => r.gloss))].join(', ')}. Unreviewed clips don't play.
        </p>
      )}
    </div>
  )

  return (
    <div className="stack sign-player" style={{ gap: '.6rem' }}>
      <div className="sign-stage" aria-live="polite">
        {!step && (
          <button type="button" className="btn secondary" onClick={() => setIdx(0)} disabled={!steps.length}>
            ▶ Sign it again
          </button>
        )}
        {step?.kind === 'video' && (
          avatarClipNeedsFace(step.clip) ? (
            <div className="stack avatar-sign-stack">
              <AvatarFace avatarId={step.clip.avatar?.avatarId ?? avatarId} word={text} />
              <div className="avatar-sign-hand">
                <video
                  key={`${idx}-${step.clip.videoUrl}`}
                  ref={video}
                  src={step.clip.videoUrl}
                  autoPlay
                  muted
                  playsInline
                  className="avatar-hand-zoom"
                  onLoadedMetadata={(e) => {
                    e.currentTarget.playbackRate = speed
                    if (step.clip.startSec != null) e.currentTarget.currentTime = step.clip.startSec
                  }}
                  onTimeUpdate={(e) => { if (step.clip.endSec != null && e.currentTarget.currentTime >= step.clip.endSec) { e.currentTarget.pause(); next() } }}
                  onEnded={next}
                  onError={next}
                  aria-label={`Sign: ${step.label}, by ${step.clip.signer}`}
                />
              </div>
            </div>
          ) : (
          <video
            key={`${idx}-${step.clip.videoUrl}`}
            ref={video}
            src={step.clip.videoUrl}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = speed
              if (step.clip.startSec != null) e.currentTarget.currentTime = step.clip.startSec
            }}
            onTimeUpdate={(e) => { if (step.clip.endSec != null && e.currentTarget.currentTime >= step.clip.endSec) { e.currentTarget.pause(); next() } }}
            onEnded={next}
            onError={next}
            aria-label={`Sign: ${step.label}, by ${step.clip.signer}`}
          />
          )
        )}
        {step?.kind === 'diagram' && (
          <figure className="letter-card" style={{ margin: 0 }}>
            <img src={step.clip.videoUrl} alt={`Handshape diagram for the letter ${step.letter}`} style={{ maxHeight: 220 }} />
            <figcaption className="badge">Still diagram · letter {step.letter} · by {step.clip.signer}</figcaption>
          </figure>
        )}
        {step?.kind === 'missing' && (
          <div className="letter-card" role="img" aria-label={`${step.signLanguage} clip for ${step.label} not yet recorded`}>
            <span className="letter" style={{ fontSize: '1.6rem' }}>{step.label}</span>
            <span className="badge">{step.signLanguage} clip not yet recorded</span>
          </div>
        )}
        {step?.kind === 'letter' && (
          <div className="letter-card" role="img" aria-label={`Fingerspell letter ${step.letter}. Letter clip needed.`}>
            <span className="letter">{step.letter}</span>
            <span className="badge">letter clip needed</span>
          </div>
        )}
      </div>
      <p className="gloss-line" aria-label="Sign order">
        {plan.gloss.tokens.map((t, i) => <span key={i} className="gloss">{t.fingerspell ? `fs-${t.gloss}` : t.gloss}</span>)}
        {plan.gloss.question === 'yes-no' && <span className="muted"> (eyebrows up)</span>}
        {plan.gloss.question === 'wh' && <span className="muted"> (eyebrows down)</span>}
      </p>
      {step?.kind === 'video' && !compact && (
        <p className="muted small-print">{step.clip.avatar ? `Performed by ${step.clip.signer} from Ricardo's own recorded sign · reviewed` : `Signed by ${step.clip.signer} · reviewed`}</p>
      )}
      {plan.missing.length > 0 && (
        <div className="notice" role="status">
          <strong>Sign clip needed</strong> for {plan.missing.filter((m) => !m.startsWith('FS-')).join(', ') || `letters ${plan.missing.map((m) => m.slice(3)).join(', ')}`}.
          {signLanguage === DEFAULT_SIGN_LANGUAGE ? ' Showing fingerspelling instead. ' : ` (${signLanguage}). Not yet recorded; ASL is never used in its place. `}<Link to="/signs">Add a recorded clip</Link>
        </div>
      )}
      {plan.refused.some((r) => r.reason === 'unverified') && (
        <p className="muted small-print">
          Waiting for Deaf review: {[...new Set(plan.refused.filter((r) => r.reason === 'unverified').map((r) => r.gloss))].join(', ')}. Unreviewed clips don't play.
        </p>
      )}
      <div className="row" role="group" aria-label="Sign speed">
        {SPEEDS.map((s) => (
          <button key={s} type="button" className={`btn small ${s === speed ? '' : 'secondary'}`} aria-pressed={s === speed}
            onClick={() => { setSpeed(s); saveSpeed(s) }}>
            {s === 1 ? 'Normal' : s === 0.75 ? 'Slow' : 'Slower'} {s}x
          </button>
        ))}
      </div>
    </div>
  )
}
