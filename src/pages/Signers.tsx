import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { AvatarPicker } from '../components/AvatarPicker'
import { CreatorAvatarPreview } from '../components/CreatorAvatarPreview'
import { VolunteerSigners } from './MeetSigners'

/**
 * Unified Signers hub: single top row with clickable buttons for My signer, Volunteer signers,
 * and (for authorized grown-ups) Signers admin and Upload ASL clips.
 */
export function Signers() {
  const { child } = useCurrentChild()
  const { isAdmin } = useSession()
  const [section, setSection] = useState<'my' | 'volunteers'>('my')

  const jumpTo = (target: 'my' | 'volunteers', id: string) => {
    setSection(target)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="stack" data-testid="signers-hub">
      <section className="card stack" data-testid={isAdmin ? 'my-avatar-creator' : child ? undefined : 'my-avatar-nobody'}>
        <h1>Signers</h1>
        <p className="muted" style={{ margin: 0 }}>Pick who signs with you, or meet the volunteer signers who share their language with our kids.</p>
        <div className="row" role="navigation" aria-label="Signers sections" data-testid="signers-quick-row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
          <button
            type="button"
            className={`btn small${section === 'my' ? '' : ' secondary'}`}
            aria-pressed={section === 'my'}
            onClick={() => jumpTo('my', 'avatar-picker-title')}
          >
            My signer
          </button>
          <button
            type="button"
            className={`btn small${section === 'volunteers' ? '' : ' secondary'}`}
            aria-pressed={section === 'volunteers'}
            onClick={() => jumpTo('volunteers', 'volunteer-signers-h')}
          >
            Volunteer signers
          </button>
          {isAdmin && (
            <>
              <Link className="btn small secondary" to="/admin/signers">Signers admin</Link>
              <Link className="btn small secondary" to="/signs">Upload ASL clips</Link>
            </>
          )}
        </div>
        <AvatarPicker childId={child?.id ?? null} childName={child?.name} />
        {!child && (
          <p className="muted small-print" style={{ margin: 0 }}>
            Your pick is saved on this device. To choose a child's signer, pick who's here: <Link to="/kids">Kids sign in</Link> · <Link to="/profiles">Who's here?</Link>
          </p>
        )}
        {isAdmin && <CreatorAvatarPreview childId={child?.id ?? null} />}
      </section>
      <VolunteerSigners />
      {isAdmin && (
        <section className="card stack" data-testid="signer-grownup-tools" aria-labelledby="signer-tools-h">
          <h2 id="signer-tools-h">Grown-up signer tools</h2>
          <p className="muted" style={{ margin: 0 }}>Authorized grown-ups can manage volunteer signer profiles and upload ASL clips from here.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <Link className="btn small" to="/admin/signers">Signers admin</Link>
            <Link className="btn small secondary" to="/signs">Upload ASL clips</Link>
          </div>
        </section>
      )}
    </div>
  )
}
