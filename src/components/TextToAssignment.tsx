import { useState } from 'react'
import { CustomWordDialog } from './CustomWordDialog'
import { parseAssignmentText } from '../lib/lessons/assignmentText'

/**
 * Next to the Talk board's text-to-talk: type what you want the students to learn ("I want the kids to learn how to say
 * 'thank you' today"). The app pulls out the word with plain rules, shows it for you to confirm or edit, then makes it a
 * custom word (trace, celebration in English + Spanish, a day's set). Nothing is sent anywhere and no signing is generated.
 */
export function TextToAssignment() {
  const [text, setText] = useState('')
  const [found, setFound] = useState<string | null>(null)
  const [none, setNone] = useState(false)
  return (
    <section className="stack" aria-label="Text to assignment" data-testid="text-to-assignment" style={{ borderTop: '1px solid #E4DDD0', paddingTop: '.6rem' }}>
      <h3 style={{ margin: 0 }}>Text to assignment</h3>
      <label>
        <span className="sr-only">What should the students learn?</span>
        <textarea rows={2} value={text} onChange={(e) => { setText(e.target.value); setNone(false) }} data-testid="tta-input"
          placeholder={'I want the kids to learn how to say "thank you" today'} />
      </label>
      {none && <p role="alert" className="muted" style={{ margin: 0 }}>I could not find the word. Put it in quotes, like “thank you”, or use New word.</p>}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="btn small" disabled={!text.trim()} onClick={() => {
          const r = parseAssignmentText(text)
          if (r.word) { setFound(r.word); setNone(false) } else { setFound(null); setNone(true) }
        }}>Make assignment</button>
        <button type="button" className="btn small secondary" onClick={() => setFound('')}>New word</button>
      </div>
      {found !== null && <CustomWordDialog key={found} initialWord={found} onClose={() => { setFound(null); setText('') }} />}
    </section>
  )
}
