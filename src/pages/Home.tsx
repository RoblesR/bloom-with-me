import { Link } from 'react-router-dom'
import site from '../lib/og/site.json'

export function Home() {
  return (
    <div className="stack">
      <section className="card" aria-labelledby="home-title">
        <h1 id="home-title">{site.title}</h1>
        <p style={{ fontSize: '1.3rem' }}>{site.tagline}</p>
        <p>
          Every phrase is said out loud, signed by a real person, and shown as a picture, all at the same time.
          Made for kids with Down syndrome, autism, and speech differences, and the grown-ups who love them.
        </p>
        <div className="row home-signin">
          <Link className="btn" to="/kids">Kids sign in</Link>
          <Link className="btn secondary" to="/login">Grown-up sign in</Link>
        </div>
        <div className="row">
          <Link className="btn secondary" to="/board">Open the talk board</Link>
          <Link className="btn secondary" to="/trace">Trace and sign</Link>
        </div>
      </section>
      <section className="card">
        <h2>Part of Bloom</h2>
        <p>
          Bloom With Me is the front door to <strong>Bloom</strong>, a nonprofit program. It is free for people who
          join the Bloom program. Schools outside the program pay for access.
        </p>
      </section>
    </div>
  )
}
