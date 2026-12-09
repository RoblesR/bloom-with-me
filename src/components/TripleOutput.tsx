import { useEffect, useMemo } from 'react'
import { planOutput } from '../lib/board/plan'
import { sayLine, sayPhrase } from '../lib/i18n/say'
import { detectLanguage, setActiveLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { signLanguageOf } from '../lib/i18n/languages'
import { useViewerSex } from '../lib/board/boardAccess'
import { PhotoOrPictogram } from './PhotoOrPictogram'
import { CardPictureControls } from './CardPictureControls'
import { FamilySignControls } from './FamilySignControls'
import { Pictogram } from './Pictogram'
import { SignPanel } from './SignPanel'

export interface TripleOutputProps {
  phrase: string
  /** Changes every time the phrase is played, so repeats replay. */
  nonce: number
  parentMode?: boolean
  onChildResponse?: (answer: string) => void
}

/**
 * Plays one phrase on three channels at the same time:
 * 1) spoken voice, 2) real-signer sign video, 3) the main picture (or choice cards).
 */
export function TripleOutput({ phrase, nonce, onChildResponse }: TripleOutputProps) {
  const sex = useViewerSex()
  const plan = useMemo(() => planOutput(phrase, sex), [phrase, sex])

  const { langs } = useLanguages()
  const typedIn = detectLanguage(plan.speech, langs)
  // A new phrase is said in every language that's on (primary first); repeats use the active one.
  useEffect(() => {
    if (plan.speech) sayPhrase(plan.speech, 'both', detectLanguage(plan.speech, langs))
  }, [plan.speech, nonce]) // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (a: string) => {
    if (a === 'Yes' || a === 'No') sayLine((s) => (a === 'Yes' ? s.yes : s.no), 'active')
    else sayPhrase(a, 'active')
    onChildResponse?.(a)
  }
  // Sign languages follow the spoken ones; a phrase typed in Spanish is signed in LSM only.
  const signLanguages = typedIn === 'en' ? langs.map(signLanguageOf) : [signLanguageOf(typedIn)]

  return (
    <>
    <section className="triple" aria-label={`Saying: ${phrase}`}>
      <div className="triple-picture card">
        <h2 className="sr-only">Picture</h2>
        {plan.picture.kind === 'single' ? (
          <>
            <PhotoOrPictogram card={plan.picture.card} size={220} />
          </>
        ) : (
          <div className="choices" role="group" aria-label="Choices">
            {plan.picture.cards.map((card) => (
              <div key={card.photoKey} className="choice-card">
                <button type="button" className="choice-btn" onClick={() => answer(card.label)} aria-label={`Choose ${card.label}`}>
                  <PhotoOrPictogram card={card} size={170} />
                  <span className="choice-label">{card.label}</span>
                </button>
              </div>
            ))}
          </div>
        )}
        {plan.answerCards && (
          <div className="row answers" role="group" aria-label="Answer">
            <button type="button" className="answer-btn" onClick={() => answer('Yes')}><Pictogram id="yes" size={90} /><span>Yes</span></button>
            <button type="button" className="answer-btn" onClick={() => answer('No')}><Pictogram id="no" size={90} /><span>No</span></button>
          </div>
        )}
      </div>
      <div className="triple-sign card">
        <h2 className="sr-only">Sign</h2>
        <SignPanel text={plan.signText} nonce={nonce} signLanguages={signLanguages} />
        <FamilySignControls text={plan.signText} lockKey={plan.picture.kind === 'single' ? plan.picture.card.photoKey : plan.picture.cards[0].photoKey} signLanguage={signLanguages[0]} />
      </div>
      <div className="triple-voice card">
        <h2 className="sr-only">Voice</h2>
        <p className="phrase-text" aria-live="polite">{phrase}</p>
        <button type="button" className="btn secondary" onClick={() => { if (typedIn !== 'en') setActiveLanguage(typedIn); sayPhrase(plan.speech, 'active', typedIn) }}>
          <span aria-hidden="true">🔊</span> Say it again
        </button>
      </div>
    </section>
    <div className="card-controls-below" data-testid="below-card-controls">
      {(plan.picture.kind === 'single' ? [plan.picture.card] : plan.picture.cards).map((card) => (
        <CardPictureControls key={card.photoKey} card={card} />
      ))}
    </div>
    </>
  )
}
