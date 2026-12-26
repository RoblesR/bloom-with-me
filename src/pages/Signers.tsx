import { Link } from 'react-router-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { AvatarPicker } from '../components/AvatarPicker'
import { CreatorAvatarPreview } from '../components/CreatorAvatarPreview'
import { VolunteerSigners } from './MeetSigners'

/**
 * Unified Signers hub: pick one of the four Bloom signers (plus coming-soon unlocks),
 * meet volunteer human signers, and (for authorized grown-ups) open signer admin and Upload ASL clips.
 */
export function Signers() {
  const { child } = useCurrentChild()
  const { isAdmin } = useSession()
  return (
    <div className="stack" data-testid="signers-hub">
      <section className="card stack" data-testid={isAdmin ? 'my-avatar-creator' : child ? undefined : 'my-avatar-nobody'}>
        <h1>Signers</h1>
        <p className="muted" style={{ margin: 0 }}>Pick who signs with you, then meet the volunteer signers who share their language with our kids.</p>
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
