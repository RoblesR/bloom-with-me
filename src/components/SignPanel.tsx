import { SignPlayer } from './SignPlayer'

/** Channel 2: the full phrase, signed by real people (see SignPlayer). */
export function SignPanel({ text, nonce }: { text: string; nonce?: number }) {
  return <SignPlayer text={text} nonce={nonce} />
}
