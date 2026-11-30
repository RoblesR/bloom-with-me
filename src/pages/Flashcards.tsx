import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { clipUrl, listPublicSessions, listPublicSigners, recordClipUse } from '../lib/signers/store'
import type { FeaturedSigner, SignerSession } from '../lib/signers/types'
import { ClipVideo } from '../components/BlobMedia'
import { Pictogram } from '../components/Pictogram'
import { pictogramFor } from '../lib/board/concepts'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { speak } from '../lib/board/speech'
import { loadSpeed, saveSpeed, SPEEDS, type SignSpeed } from '../lib/sign/steps'

/** Flashcards for one featured signer session: word on the front, the signer's clip on the back. */
export function Flashcards() {
  const { signerId, sessionId } = useParams()
  const { child } = useCurrentChild()
  const [signer, setSigner] = useState<FeaturedSigner | null>(null)
  const [session, setSession] = useState<SignerSession | null>(null)
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [speed, setSpeed] = useState<SignSpeed>(loadSpeed)

  useEffect(() => {
    listPublicSigners().then((l) => setSigner(l.find((s) => s.id === signerId) ?? null))
    listPublicSessions(signerId).then((l) => setSession(l.find((s) => s.id === sessionId) ?? null))
  }, [signerId, sessionId])

  if (!session || !signer) return <p className="muted">Loading…</p>
  if (signer.release.status !== 'signed') return <p className="notice">These flashcards aren't available yet.</p>
  const clips = session.clips
  if (!clips.length) return <p className="muted">No flashcards in this session yet.</p>
  const clip = clips[i]
  const url = clipUrl(session, clip)
  const go = (d: number) => { setI((i + d + clips.length) % clips.length); setFlipped(false) }

  return (
    <div className="stack">
      <Link to="/signers">← Meet our signers</Link>
      <h1>{session.title} <span className="muted" style={{ fontSize: '1rem' }}>with {signer.name}</span></h1>
      <p className="muted">Card {i + 1} of {clips.length}</p>
      <div className="card flashcard" aria-live="polite">
        {!flipped ? (
          <button type="button" className="flash-front" onClick={() => { setFlipped(true); speak(clip.english); recordClipUse(signer.id) }} aria-label={`${clip.english}. Tap to see the sign`}>
            <Pictogram id={pictogramFor(clip.english, child?.sex, 'talk')} size={140} label="" />
            <span className="flash-word">{clip.english}</span>
            <span className="muted">Tap to see the sign</span>
          </button>
        ) : (
          <div className="stack" style={{ alignItems: 'center' }}>
            {url && clip.verified ? <ClipVideo src={url} startSec={clip.startSec} endSec={clip.endSec} label={`${signer.name} signs ${clip.english}`} playbackRate={speed} /> : <p className="notice">{url ? 'Waiting for Deaf review. This clip plays once it is verified.' : 'Sign clip needed'}</p>}
            <span className="flash-word">{clip.english}</span>
            <button type="button" className="btn secondary small" onClick={() => setFlipped(false)}>Flip back</button>
          </div>
        )}
      </div>
      <div className="row">
        <button className="btn secondary" onClick={() => go(-1)}>← Back</button>
        <button className="btn" onClick={() => go(1)}>Next →</button>
        <span role="group" aria-label="Sign speed" className="row">
          {SPEEDS.map((s) => <button key={s} className={`btn small ${s === speed ? '' : 'secondary'}`} aria-pressed={s === speed} onClick={() => { setSpeed(s); saveSpeed(s) }}>{s}x</button>)}
        </span>
      </div>
    </div>
  )
}
