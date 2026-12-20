import { Link } from 'react-router-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { AvatarPicker } from '../components/AvatarPicker'
import { CreatorAvatarPreview } from '../components/CreatorAvatarPreview'

/**
 * /my-avatar: the kid-facing page where a student picks which unlocked avatar performs their signs. No grown-up sign-in needed.
 * Bloom admins (same isAdmin check as the other admin pages) also get a Creator preview of every avatar's live clips,
 * even when no kid profile is picked.
 */
export function MyAvatar() {
  const { child } = useCurrentChild()
  const { isAdmin } = useSession()
  if (!child) return isAdmin ? (
    <div className="card stack" data-testid="my-avatar-creator">
      <h1>My signer</h1>
      <CreatorAvatarPreview />
      <p className="muted small-print" style={{ margin: 0 }}>
        To choose a child's signer, pick who's here first: <Link to="/kids">Kids sign in</Link> · <Link to="/profiles">Who's here?</Link>
      </p>
    </div>
  ) : (
    <div className="card stack" data-testid="my-avatar-nobody">
      <h1>My signer</h1>
      <p>Pick who's here first, then choose who shows your signs.</p>
      <div className="row"><Link className="btn" to="/kids">Kids sign in</Link><Link className="btn secondary" to="/profiles">Who's here?</Link></div>
    </div>
  )
  return (
    <div className="card stack">
      <h1>My signer</h1>
      <AvatarPicker childId={child.id} childName={child.name} />
      {isAdmin && <CreatorAvatarPreview />}
    </div>
  )
}
