import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listPublicSessions, listPublicSigners } from '../lib/signers/store'
import type { FeaturedSigner, SignerSession } from '../lib/signers/types'
import { useBlobUrl } from '../components/BlobMedia'

function SignerCard({ signer, sessions }: { signer: FeaturedSigner; sessions: SignerSession[] }) {
  const photo = useBlobUrl(signer.photo)
  return (
    <article className="card stack signer-card" aria-labelledby={`sg-${signer.id}`}>
      {photo ? <img src={photo} alt={`Photo of ${signer.name}`} className="signer-photo" /> : <span className="avatar" aria-hidden="true">{signer.name.slice(0, 1)}</span>}
      <h2 id={`sg-${signer.id}`}>{signer.name}</h2>
      {signer.shareIdentity && signer.identity && <p className="badge" style={{ alignSelf: 'flex-start' }}>{signer.identity}</p>}
      <p>{signer.bio}</p>
      {signer.links.length > 0 && (
        <ul className="row" style={{ listStyle: 'none', padding: 0 }}>
          {signer.links.map((l) => <li key={l.url}><a className="btn small secondary" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a></li>)}
        </ul>
      )}
      {sessions.length > 0 && (
        <div className="stack" style={{ gap: '.4rem' }}>
          <h3>Learn with {signer.name.split(' ')[0]}</h3>
          {sessions.map((s) => (
            <Link key={s.id} className="btn small" to={`/signers/${signer.id}/sessions/${s.id}`}>{s.title} · {s.clips.length} flashcards</Link>
          ))}
        </div>
      )}
    </article>
  )
}

/** Public "Meet our signers" page: real Deaf creators and sign language educators who teach in Bloom. */
export function MeetSigners() {
  const [signers, setSigners] = useState<FeaturedSigner[]>([])
  const [sessions, setSessions] = useState<SignerSession[]>([])
  useEffect(() => {
    listPublicSigners().then((l) => setSigners(l.filter((s) => s.published && s.release.status === 'signed')))
    listPublicSessions().then(setSessions)
  }, [])
  return (
    <div className="stack">
      <section className="card">
        <h1>Meet our signers</h1>
        <p style={{ fontSize: '1.2rem' }}>
          Every sign in Bloom With Me is a real person. Our signers are Deaf creators and sign language educators. They
          teach words, phrases, and everyday moments, like "Can I pet your dog?", at a pace kids can follow.
        </p>
      </section>
      {signers.length === 0 ? <p className="muted">Our first featured signers are coming soon.</p> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {signers.map((s) => <SignerCard key={s.id} signer={s} sessions={sessions.filter((x) => x.signerId === s.id)} />)}
        </div>
      )}
    </div>
  )
}
