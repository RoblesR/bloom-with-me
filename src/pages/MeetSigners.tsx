import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listPublicSessions, listPublicSigners } from '../lib/signers/store'
import type { FeaturedSigner, SignerSession } from '../lib/signers/types'
import { useBlobUrl } from '../components/BlobMedia'
import { avatarClipsFor, BUILT_IN_AVATARS, getAvatar, type BuiltInAvatar } from '../lib/sign/avatars'
import { isPlayable } from '../lib/sign/signSource'

/** One of the four built-in avatar signers: its picture, and either its avatar-performed signs or "Sign coming soon". */
function AvatarCard({ avatar }: { avatar: BuiltInAvatar }) {
  const clips = avatarClipsFor(avatar.id).filter(isPlayable)
  return (
    <article className="card stack signer-card" aria-labelledby={`av-${avatar.id}`} data-testid="avatar-signer">
      <img src={avatar.image} alt={avatar.alt} className="signer-photo is-avatar" loading="lazy" decoding="async" />
      <h2 id={`av-${avatar.id}`}>{avatar.name}</h2>
      <p className="badge" style={{ alignSelf: 'flex-start' }}>Bloom avatar</p>
      {clips.length > 0
        ? <p data-testid="avatar-sign-count">{clips.length} {clips.length === 1 ? 'sign' : 'signs'} performed, made from Ricardo's own recorded hand signs.</p>
        : <p className="muted" data-testid="avatar-sign-soon">Sign coming soon</p>}
    </article>
  )
}

function SignerCard({ signer, sessions }: { signer: FeaturedSigner; sessions: SignerSession[] }) {
  const photo = useBlobUrl(signer.photo)
  const avatar = getAvatar(signer.avatarId)
  return (
    <article className="card stack signer-card" aria-labelledby={`sg-${signer.id}`}>
      {photo ? <img src={photo} alt={`Photo of ${signer.name}`} className="signer-photo" />
        : avatar ? <img src={avatar.image} alt={avatar.alt} className="signer-photo is-avatar" loading="lazy" decoding="async" />
        : <span className="avatar" aria-hidden="true">{signer.name.slice(0, 1)}</span>}
      {!photo && avatar && <p className="badge" style={{ alignSelf: 'flex-start' }}>Avatar picture</p>}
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
        <p className="muted">Our signers are volunteers who donate their time to help kids learn to sign.</p>
        <p style={{ fontSize: '1.2rem' }}>
          Every sign in Bloom With Me starts with a real person's recording. Our signers are Deaf creators and sign language
          educators. They teach words, phrases, and everyday moments, like "Can I pet your dog?", at a pace kids can follow.
          Our four Bloom avatars perform signs too, and each avatar sign is made from Ricardo's own recorded hands. Until a
          sign is ready, you will see "Sign coming soon".
        </p>
      </section>
      <section className="stack" aria-labelledby="avatars-h">
        <h2 id="avatars-h">Our Bloom avatars</h2>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
          {BUILT_IN_AVATARS.map((a) => <AvatarCard key={a.id} avatar={a} />)}
        </div>
      </section>
      {signers.length === 0 ? <p className="muted">Our first featured signers are coming soon.</p> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {signers.map((s) => <SignerCard key={s.id} signer={s} sessions={sessions.filter((x) => x.signerId === s.id)} />)}
        </div>
      )}
    </div>
  )
}
