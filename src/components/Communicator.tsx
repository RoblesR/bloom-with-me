import { useEffect } from 'react'
import { mainSubject } from '../lib/board/subject'
import { useViewerSex } from '../lib/board/boardAccess'
import { detectLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { signLanguageOf } from '../lib/i18n/languages'
import { Pictogram } from './Pictogram'
import { restroomCardUrl } from '../lib/cards/builtinPhotos'
import { SignPanel } from './SignPanel'

/** Live result of speaking to the child: signer + optional subject flashcard. Nothing is saved here. */
export function CommunicatorOverlay({ text, nonce, onClose }: { text: string; nonce: number; onClose: () => void }) {
  const sex = useViewerSex()
  const { langs } = useLanguages()
  const typedIn = detectLanguage(text, langs)
  const signLanguages = typedIn === 'en' ? langs.map(signLanguageOf) : [signLanguageOf(typedIn)]
  const subject = mainSubject(text, sex)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="communicator-overlay" role="dialog" aria-label={`Saying: ${text}`} aria-modal="true">
      <div className="communicator-card">
        {subject && (
          <div className="subject-flashcard" data-testid="subject-flashcard">
            {restroomCardUrl(text, sex) && subject.pictogram.startsWith('restroom-') ? (
              <img src={restroomCardUrl(text, sex)} alt={subject.label} width={220} height={220} data-pictogram={subject.pictogram} data-card-art={restroomCardUrl(text, sex)} style={{ maxWidth: '100%', height: 'auto', objectFit: 'contain' }} />
            ) : <Pictogram id={subject.pictogram} label={subject.label} size={200} />}
            <p className="subject-flashcard-label">{subject.label}</p>
          </div>
        )}
        <div className="communicator-sign">
          <SignPanel text={text} nonce={nonce} signLanguages={signLanguages} />
        </div>
        <p className="phrase-text" aria-live="polite">{text}</p>
        <button type="button" className="btn secondary" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

/**
 * Non-blocking "add this to your saved phrases?" prompt. No is the default:
 * it auto-dismisses after 10s, and the parent can also dismiss it by typing again.
 * Only Yes saves the phrase.
 */
export function SavePhrasePrompt({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onNo, 10_000)
    return () => window.clearTimeout(t)
  }, [text, onNo, onYes])
  return (
    <div className="save-phrase-prompt" role="dialog" aria-label="Add this to your saved phrases?" data-testid="save-phrase-prompt">
      <p>Add this to your saved phrases?</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button type="button" className="btn" onClick={onYes}>Yes</button>
        <button type="button" className="btn secondary" onClick={onNo} autoFocus data-default="no">No</button>
      </div>
    </div>
  )
}
