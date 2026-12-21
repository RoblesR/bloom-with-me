import { Link } from 'react-router-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { useSession } from '../lib/auth/Session'
import { AvatarPicker } from '../components/AvatarPicker'
import { CreatorAvatarPreview } from '../components/CreatorAvatarPreview'

/**
 * /my-avatar: the kid-facing page where a student picks which unlocked avatar performs their signs. No grown-up sign-in needed.
 * Bloom admins (same isAdmin check as the other admin pages) also get a Creator preview of every avatar's live clips,
 * even when no kid profile is picked. With no kid picked, the starter signers can still be picked and saved for this device.
 */
export function MyAvatar() {
  const { child } = useCurrentChild()
  const { isAdmin } = useSession()
  // No kid picked (signed out, or an admin on their own): still let anyone pick one of the four starter signers, saved for this device.
  if (!child) return (
    <div className="card stack" data-testid={isAdmin ? 'my-avatar-creator' : 'my-avatar-nobody'}>
      <h1>My signer</h1>
      <AvatarPicker childId={null} />
      <p className="muted small-print" style={{ margin: 0 }}>
        Your pick is saved on this device. To choose a child's signer, pick who's here: <Link to="/kids">Kids sign in</Link> · <Link to="/profiles">Who's here?</Link>
      </p>
      {isAdmin && <CreatorAvatarPreview childId={null} />}
    </div>
  )
  return (
    <div className="card stack">
      <h1>My signer</h1>
      <AvatarPicker childId={child.id} childName={child.name} />
      {isAdmin && <CreatorAvatarPreview childId={child.id} />}
    </div>
  )
}
