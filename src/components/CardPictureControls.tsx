import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useSession } from '../lib/auth/Session'
import { canManageBoard, isGrownUpMode, requestEdit, useGrownUpMode } from '../lib/board/boardAccess'
import { compressImage } from '../lib/board/compressImage'
import { getPhoto, removePhoto, savePhoto } from '../lib/board/photos'
import { getCardAnimation, getNeonText, setNeonText, isCardLocked, mediaVersion, onCardMediaChange, removeCardAnimation, saveCardAnimation, setCardLocked } from '../lib/board/cardMedia'
import type { PictureCard } from '../lib/board/plan'
import { isCreator } from '../lib/board/creator'

const useMediaVersion = () => useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)

/** Grown-up account? (parent/family, teacher, staff, BII, admin; not signer-only or signed out) */
export function useGrownUpAccount(): boolean {
  const { parent, isAdmin, isStaff, isTeacher, isSigner } = useSession()
  return canManageBoard({ signedIn: !!parent, isAdmin, isStaff, isTeacher, isSigner })
}

/**
 * Grown-up controls for one card's picture: take/choose, remove, lock, and an optional celebration animation.
 * They are visible to grown-up accounts even before edit mode; tapping one asks the grown-up question first.
 * A locked picture hides the change controls until a grown-up unlocks it (which also needs edit mode).
 */
export function CardPictureControls({ card, showAnimation = true }: { card: PictureCard; showAnimation?: boolean }) {
  const grownUp = useGrownUpAccount()
  const editOn = useGrownUpMode()
  const creator = isCreator(useSession().parent)
  const [neon, setNeon] = useState('')
  const v = useMediaVersion()
  const [hasPhoto, setHasPhoto] = useState(false)
  const [locked, setLocked] = useState(false)
  const [hasAnim, setHasAnim] = useState(false)
  const [error, setError] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const anim = useRef<HTMLInputElement>(null)
  const key = card.photoKey

  useEffect(() => {
    let alive = true
    Promise.all([getPhoto(key), isCardLocked(key), getCardAnimation(key), getNeonText(key)]).then(([p, l, a, n]) => {
      if (!alive) return
      setHasPhoto(!!p); setLocked(l); setHasAnim(!!a); setNeon(n ?? '')
    })
    return () => { alive = false }
  }, [key, v])

  if (!grownUp) return null
  const guard = (fn: () => void) => () => requestEdit(fn)
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'That did not work. Try again.')

  return (
    <div className="stack card-picture-controls" style={{ alignItems: 'center', gap: '.3rem' }} data-testid="card-picture-controls">
      {!editOn && <p className="muted small-print" style={{ margin: 0 }}>Grown-ups: tap a button and answer the quick question to edit.</p>}
      {locked ? (
        <div className="row" style={{ justifyContent: 'center' }}>
          <span className="badge" data-testid="picture-locked">🔒 Picture locked</span>
          {creator && (
            <button type="button" className="btn small secondary" data-testid="creator-unlock" onClick={guard(() => { void setCardLocked(key, false) })}>
              Unlock picture<span className="sr-only"> for {card.label}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn small secondary" onClick={guard(() => camera.current?.click())}>Take a photo<span className="sr-only"> for {card.label}</span></button>
          <button type="button" className="btn small secondary" onClick={guard(() => picker.current?.click())}>
            {hasPhoto ? 'Choose a different picture' : 'Choose a picture'}<span className="sr-only"> for {card.label}</span>
          </button>
          {hasPhoto && (
            <button type="button" className="btn small secondary" onClick={guard(() => { void removePhoto(key).then(() => setHasPhoto(false)) })}>
              Remove picture<span className="sr-only"> for {card.label}</span>
            </button>
          )}
          {showAnimation && <button type="button" className="btn small secondary" onClick={guard(() => anim.current?.click())}>
            {hasAnim ? 'Replace animation' : 'Add animation'}<span className="sr-only"> for {card.label}</span>
          </button>}
          {showAnimation && hasAnim && (
            <button type="button" className="btn small secondary" onClick={guard(() => { void removeCardAnimation(key) })}>Remove animation<span className="sr-only"> for {card.label}</span></button>
          )}
          <button type="button" className="btn small secondary" onClick={guard(() => { void setCardLocked(key, true) })}>🔒 Lock picture<span className="sr-only"> for {card.label}</span></button>
          {creator && showAnimation && (
            <label className="row" style={{ gap: '.3rem', alignItems: 'center' }}>
              <span className="small-print">Neon word</span>
              <input value={neon} maxLength={30} placeholder={card.label} aria-label={`Neon word for ${card.label}`} data-testid="neon-word-input"
                onChange={(e) => setNeon(e.target.value)} onBlur={() => { if (isGrownUpMode()) void setNeonText(key, neon) }} size={10} />
            </label>
          )}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={`Camera for ${card.label}`} onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f || !isGrownUpMode()) return
            try { await savePhoto(key, await compressImage(f)); setHasPhoto(true); setError('') } catch (err) { fail(err) }
          }} />
          <input ref={picker} type="file" accept="image/*" hidden aria-label={`Picture file for ${card.label}`} onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f || !isGrownUpMode()) return
            try { await savePhoto(key, await compressImage(f)); setHasPhoto(true); setError('') } catch (err) { fail(err) }
          }} />
          {showAnimation && <input ref={anim} type="file" accept="image/gif,image/webp,video/mp4,video/webm" hidden aria-label={`Animation file for ${card.label}`} onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f || !isGrownUpMode()) return
            try { await saveCardAnimation(key, f); setError('') } catch (err) { fail(err) }
          }} />}
        </div>
      )}
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
    </div>
  )
}
