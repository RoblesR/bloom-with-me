import { Link } from 'react-router-dom'
import site from '../lib/og/site.json'
import { useT } from '../lib/i18n/ui'

export function Home() {
  const t = useT()
  return (
    <div className="stack">
      <section className="card" aria-labelledby="home-title">
        <h1 id="home-title" style={{ margin: 0 }}>
          <img
            className="home-logo"
            src="/bloom-logo.webp"
            alt={site.title}
            width={1280}
            height={720}
            decoding="async"
          />
        </h1>
        <p style={{ fontSize: '1.3rem' }}>{t(site.tagline)}</p>
        <p>{t('Every phrase is said out loud, signed by a real person, and shown as a picture, all at the same time. Made for kids with Down syndrome, autism, and speech differences, and the grown-ups who love them.')}</p>
        <div className="row home-signin">
          <Link className="btn" to="/kids">{t('Kids sign in')}</Link>
          <Link className="btn secondary" to="/login">{t('Grown-up sign in')}</Link>
        </div>
        <div className="row">
          <Link className="btn secondary" to="/board">{t('Open the talk board')}</Link>
          <Link className="btn secondary" to="/trace">{t('Trace and sign')}</Link>
        </div>
      </section>
      <footer className="card" aria-labelledby="home-bloom">
        <h2 id="home-bloom">Bloom</h2>
        <p>
          <a href="https://www.supportnow.org/special-needs-app-development" target="_blank" rel="noopener noreferrer">Support finishing the app for the Bloom Down Syndrome and Autism Bridge Foundation Academy</a>
        </p>
      </footer>
    </div>
  )
}
