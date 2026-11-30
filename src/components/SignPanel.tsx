import { useEffect, useState } from 'react'
import { SignPlayer } from './SignPlayer'
import { DEFAULT_SIGN_LANGUAGE, SIGN_LANGUAGES, type SignLanguageCode } from '../lib/i18n/languages'

/**
 * Channel 2: the full phrase, signed by real people (see SignPlayer). With two languages on, the
 * first language's sign language plays, then the second's (e.g. ASL then LSM), each labeled.
 */
export function SignPanel({ text, nonce, signLanguages = [DEFAULT_SIGN_LANGUAGE] }: { text: string; nonce?: number; signLanguages?: SignLanguageCode[] }) {
  const list = signLanguages.length ? [...new Set(signLanguages)] : [DEFAULT_SIGN_LANGUAGE]
  const [shown, setShown] = useState(1)
  useEffect(() => { setShown(1) }, [text, nonce, list.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  if (list.length === 1) return <SignPlayer text={text} nonce={nonce} signLanguage={list[0]} />
  return (
    <div className="stack" style={{ gap: '.8rem' }}>
      {list.slice(0, shown).map((sl, i) => (
        <section key={sl} aria-label={SIGN_LANGUAGES[sl]} className="stack" style={{ gap: '.3rem' }}>
          <span className="badge sl-badge" style={{ alignSelf: 'flex-start' }}>{sl}</span>
          <SignPlayer text={text} nonce={nonce} signLanguage={sl} compact
            onDone={() => { if (i === shown - 1) setShown((n) => Math.min(list.length, n + 1)) }} />
        </section>
      ))}
    </div>
  )
}
