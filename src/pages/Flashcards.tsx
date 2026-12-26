import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { clipUrl, listPublicSessions, listPublicSigners } from '../lib/signers/store'
import type { FeaturedSigner, SignerSession } from '../lib/signers/types'
import { TopBarTools } from '../components/TopBar'
import { WordLoopView } from '../components/WordLoopView'
import type { SignClip } from '../lib/sign/types'
import { recordTracing } from '../lib/progress/tracing'
import { Pictogram } from '../components/Pictogram'
import { pictogramFor } from '../lib/board/concepts'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useViewerSex } from '../lib/board/boardAccess'

/** Flashcards for one featured signer session. Each word runs the shared WordLoop; the word sign is this signer's verified clip. */
export function Flashcards() {
  const { signerId, sessionId } = useParams()
  const { child } = useCurrentChild()
  const sex = useViewerSex()
  const [signer, setSigner] = useState<FeaturedSigner | null>(null)
  const [session, setSession] = useState<SignerSession | null>(null)
  const [i, setI] = useState(0)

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
  const go = (d: number) => setI((i + d + clips.length) % clips.length)

  const wordClip: SignClip | null = url ? {
    gloss: clip.english.toUpperCase(), videoUrl: url, signer: signer.name, signerId: signer.id,
    license: `Bloom talent release ${signer.release.version ?? 'v1'}${signer.release.signedOn ? ` (signed ${signer.release.signedOn})` : ''}`,
    source: `Featured signer session: ${session.title}`, verified: clip.verified, kind: 'word', startSec: clip.startSec, endSec: clip.endSec,
  } : null

  return (
    <div className="stack">
      <TopBarTools>
        <Link className="btn small secondary" to="/signers">← Signers</Link>
        <button type="button" className="btn small secondary" onClick={() => go(-1)}>← Back</button>
        <button type="button" className="btn small" onClick={() => go(1)}>Next →</button>
      </TopBarTools>
      <h1>{session.title} <span className="muted" style={{ fontSize: '1rem' }}>with {signer.name}</span></h1>
      <div className="row">
        <Pictogram id={pictogramFor(clip.english, sex, 'talk')} size={90} label="" />
        <div>
          <p className="flash-word" style={{ margin: 0 }}>{clip.english}</p>
          <p className="muted" style={{ margin: 0 }}>Card {i + 1} of {clips.length}{url && !clip.verified ? ' · this clip is waiting for Deaf review, so it will show "sign clip needed"' : ''}</p>
        </div>
      </div>
      <WordLoopView key={`${session.id}-${i}`} word={clip.english} wordClip={wordClip}
        onLetterTraced={(l) => recordTracing(child?.id, 'letter', l)}
        onComplete={(w, run) => { if (run === 1) recordTracing(child?.id, 'word', w) }} />
    </div>
  )
}
