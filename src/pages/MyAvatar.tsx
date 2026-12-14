import { Link } from 'react-router-dom'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { AvatarPicker } from '../components/AvatarPicker'

/** /my-avatar: the kid-facing page where a student picks which unlocked avatar performs their signs. No grown-up sign-in needed. */
export function MyAvatar() {
  const { child } = useCurrentChild()
  if (!child) return (
    <div className="card stack" data-testid="my-avatar-nobody">
      <h1>My signer</h1>
      <p>Pick who's here first, then choose who shows your signs.</p>
      <div className="row"><Link className="btn" to="/kids">Kids sign in</Link><Link className="btn secondary" to="/profiles">Who's here?</Link></div>
    </div>
  )
  return <div className="card stack"><h1>My signer</h1><AvatarPicker childId={child.id} childName={child.name} /></div>
}
