import { Link } from 'react-router-dom'
import site from '../lib/og/site.json'
import { useT } from '../lib/i18n/ui'

export function Home() {
  const t = useT()
  return (
    <div className="stack">
      <section className="card" aria-labelledby="home-title">
        <h1 id="home-title">{site.title}</h1>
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
      <section className="card">
        <h2>{t('Part of Bloom')}</h2>
        <p>
          Bloom With Me is the front door to <strong>Bloom</strong>, a nonprofit program. It is free for people who
          join the Bloom program. Schools outside the program pay for access.
        </p>
        <p>
          Donate to help fully develop Bloom With Me and publish it in the app store, for the Bloom With Me, Down
          Syndrome and Autism Bridge Foundation Academy. Donations are not tax-deductible.{' '}
          <a href="https://www.supportnow.org/special-needs-app-development" target="_blank" rel="noopener noreferrer">Donate on SupportNow</a>
        </p>
      </section>
    </div>
  )
}
