import { getPickableAvatar } from '../lib/sign/avatarUnlocks'
import { avatarForWord } from '../lib/sign/avatars'

/**
 * The kid's chosen avatar "speaking" in the sign square: the avatar fills the card, bobs gently, and a speech bubble shows
 * what is being said (a single letter shows big). It is a still picture that moves a little, it never pretends to sign.
 * Works for every letter and every avatar. The sound itself is the child-style voice (see lib/i18n/voice.ts).
 */
export function AvatarSpeaking({ text, lang, avatarId, word, caption = true }: { text: string; lang?: string; avatarId?: string; word?: string; /** false = no speech bubble / caption (praise lines): only the avatar speaking, the voice still plays. */ caption?: boolean }) {
  const a = getPickableAvatar(avatarId) ?? avatarForWord(word ?? '')
  const isLetter = text.trim().length <= 2
  return (
    <figure className={`avatar-speaking${isLetter ? ' is-letter' : ''}`} data-testid="avatar-speaking" data-avatar={a.id} data-said={text}>
      <img src={a.image} alt={a.alt} decoding="async" />
      {caption && <p className="avatar-bubble" aria-live="assertive" lang={lang} data-testid="avatar-speaking-text">
        <span>{text}</span>
        <span className="talk-bars" aria-hidden="true"><i /><i /><i /></span>
      </p>}
      {!caption && <span className="sr-only" aria-live="assertive" lang={lang}>{text}</span>}
    </figure>
  )
}
