import { useCallback, useEffect, useState } from 'react'
import { getPoints, POINTS, type PointsBreakdown } from '../lib/progress/points'
import { effectiveAvatarId, onAvatarChoiceChange, setAvatarChoice } from '../lib/sign/avatarChoice'
import { COMING_SOON_TIERS, EXTRA_AVATARS, lockedAvatars, nextUnlock, unlockedAvatars, type UnlockableAvatar } from '../lib/sign/avatarUnlocks'
import type { BuiltInAvatar } from '../lib/sign/avatars'

/**
 * Kid-facing switcher: pick which unlocked avatar performs your signs. The four Bloom avatars are always unlocked;
 * more unlock with points earned by finishing tracing, lessons and daily words. The choice is saved for this student.
 * Test hooks: `extras` and `tiers` replace the (currently empty) unlockable list.
 */
export function AvatarPicker({ childId, childName, extras = EXTRA_AVATARS, tiers = COMING_SOON_TIERS }: { /** The kid whose signer is being picked; null/undefined = no kid picked, saved for this device. */ childId?: string | null; childName?: string; extras?: readonly UnlockableAvatar[]; tiers?: readonly number[] }) {
  const [points, setPoints] = useState<PointsBreakdown | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [saved, setSaved] = useState('')
  const load = useCallback(async () => { setPoints(await getPoints(childId ?? null)); setChosen(await effectiveAvatarId(childId ?? null)) }, [childId])
  useEffect(() => { void load() }, [load])
  // Stay in sync when the signer is changed somewhere else on the page (e.g. the admin creator preview).
  useEffect(() => onAvatarChoiceChange(() => { effectiveAvatarId(childId ?? null).then(setChosen).catch(() => {}) }), [childId])
  if (!points || !chosen) return <p className="muted" role="status">Loading…</p>

  const total = points.total
  const open: BuiltInAvatar[] = unlockedAvatars(total, extras)
  const locked = lockedAvatars(total, extras)
  const next = nextUnlock(total, extras, tiers)
  const upcoming = locked.length === 0 ? tiers.filter((n) => n > total) : []
  const pick = async (a: BuiltInAvatar) => {
    try {
      await setAvatarChoice(childId ?? null, a.id, total)
      setChosen(a.id)
      setSaved(`${a.name} will sign for ${childName || 'you'}.`)
    } catch { setSaved(`Could not save ${a.name} right now. Please try again.`) }
  }
  return (
    <section className="stack avatar-picker" aria-labelledby="avatar-picker-title" data-testid="avatar-picker">
      <h2 id="avatar-picker-title">{childName ? `${childName}'s signer` : 'My signer'}</h2>
      <p className="muted" style={{ margin: 0 }}>Pick who shows the signs. You can change any time.</p>
      <div className="row avatar-grid" role="radiogroup" aria-label="Choose your signer" style={{ flexWrap: 'wrap' }}>
        {open.map((a) => (
          <button key={a.id} type="button" role="radio" aria-checked={chosen === a.id} data-testid="avatar-option" data-avatar={a.id}
            className={`choice-btn avatar-option${chosen === a.id ? ' is-chosen' : ''}`} onClick={() => { void pick(a) }}>
            <img src={a.image} alt={a.alt} width={96} height={96} decoding="async" />
            <span className="choice-label">{a.name}</span>
            {chosen === a.id && <span className="badge avatar-chosen-badge" data-testid="avatar-chosen-badge">✓ Selected · Signing for you</span>}
          </button>
        ))}
        {locked.map((a) => (
          <div key={a.id} className="choice-btn avatar-option is-locked" data-testid="avatar-locked" role="img" aria-label={`${a.name}: locked. Earn ${a.pointsRequired} points to unlock.`}>
            <span className="avatar-lock" aria-hidden="true">🔒</span>
            <span className="choice-label">{a.name}</span>
            <span className="badge">{a.pointsRequired} points</span>
          </div>
        ))}
        {upcoming.map((n) => (
          <div key={n} className="choice-btn avatar-option is-locked" data-testid="avatar-soon-slot" role="img" aria-label={`A new avatar is coming soon. It will unlock at ${n} points.`}>
            <span className="avatar-lock" aria-hidden="true">🔒</span>
            <span className="choice-label">Coming soon</span>
            <span className="badge">{n} points</span>
          </div>
        ))}
      </div>
      <p data-testid="avatar-points" style={{ margin: 0 }}><strong>{total}</strong> point{total === 1 ? '' : 's'}{next ? <> · {next.pointsRequired - total} more for {next.avatar ? next.avatar.name : 'the next avatar'}</> : ' · every avatar unlocked!'}</p>
      <p className="muted small-print" style={{ margin: 0 }}>Points: a letter traced {POINTS.letter}, a word traced {POINTS.word}, a lesson card {POINTS.lessonCard}, a daily word learned {POINTS.learnedWord}. The same one counts up to {POINTS.repeatCap} times.</p>
      <p className="muted small-print" role="status" aria-live="polite" data-testid="avatar-saved" style={{ margin: 0 }}>{saved}</p>
    </section>
  )
}
