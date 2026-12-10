import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TopBarTools } from '../components/TopBar'
import { WordLoopView } from '../components/WordLoopView'
import { loadSettings } from '../lib/settings'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { recordTracing } from '../lib/progress/tracing'

export const TRACE_WORDS = ['APPLE', 'WATER', 'MOM', 'DAD', 'DOG', 'CAT', 'HELP', 'YES', 'NO', 'PLAY']

/**
 * Trace & sign. Every word runs the shared WordLoop: trace each letter -> fingerspell the
 * whole word -> "You just spelled apple, great job!" -> the word's sign -> the word spoken.
 */
export function Trace() {
  const { parent } = useSession()
  const { child } = useCurrentChild()
  const settings = useMemo(loadSettings, [])
  const [params] = useSearchParams()
  const [word, setWord] = useState(() => { const w = (params.get('word') ?? '').trim().toUpperCase(); return /^[A-Z]{1,24}$/.test(w) ? w : 'APPLE' })
  const [custom, setCustom] = useState('')
  const shownWord = (w: string) => (settings.traceCase === 'lower' ? w.toLowerCase() : w)

  return (
    <div className="stack">
      <TopBarTools>
        <label className="row" style={{ flexDirection: 'row' }}>
          <span>Word</span>
          <select value={TRACE_WORDS.includes(word) ? word : ''} onChange={(e) => e.target.value && setWord(e.target.value)} aria-label="Pick a word">
            {!TRACE_WORDS.includes(word) && <option value="">{shownWord(word)}</option>}
            {TRACE_WORDS.map((w) => <option key={w} value={w}>{shownWord(w)}</option>)}
          </select>
        </label>
        <form className="row" onSubmit={(e) => { e.preventDefault(); const w = custom.toUpperCase().replace(/[^A-Z]/g, ''); if (w) setWord(w) }}>
          <label><span className="sr-only">Your own word</span><input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Your own word" size={12} /></label>
          <button className="btn small" type="submit">Use word</button>
        </form>
        {parent && <Link className="btn small secondary" to="/settings">Tracing settings</Link>}
      </TopBarTools>
      <h1 className="sr-only">Trace and sign</h1>
      <WordLoopView key={word} word={word} backTo="/"
        onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
        onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }} />
    </div>
  )
}
