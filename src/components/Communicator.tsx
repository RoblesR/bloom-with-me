import { useEffect } from 'react'
import { mainSubject } from '../lib/board/subject'
import { useViewerSex } from '../lib/board/boardAccess'
import { detectLanguage, useLanguages } from '../lib/i18n/langPrefs'
import { signLanguageOf } from '../lib/i18n/languages'
import { Pictogram } from './Pictogram'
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
            <Pictogram id={subject.pictogram} label={subject.label} size={200} />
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
export function SavePhrasePrompt({ text, onYes, onNo, duplicate = false }: { text: string; onYes: () => void; onNo: () => void; duplicate?: boolean }) {
  useEffect(() => {
    const t = window.setTimeout(onNo, 10_000)
    return () => window.clearTimeout(t)
  }, [text, onNo, onYes])
  return (
    <div className="save-phrase-prompt" role="dialog" aria-label="Add this to your saved phrases?" data-testid="save-phrase-prompt">
      <p>{duplicate ? 'This has already been added. Do you want to replace it?' : 'Add this to your saved phrases?'}</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button type="button" className="btn" onClick={onYes}>{duplicate ? 'Replace' : 'Yes'}</button>
        <button type="button" className="btn secondary" onClick={onNo} autoFocus data-default="no">{duplicate ? 'Cancel' : 'No'}</button>
      </div>
    </div>
  )
}
