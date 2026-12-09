import { useEffect, useRef, useState } from 'react'
import { Pictogram } from './Pictogram'
import { getPhoto, removePhoto, savePhoto } from '../lib/board/photos'
import type { PictureCard } from '../lib/board/plan'
import { PlaceBadge } from './PlaceBadge'
import { useSession } from '../lib/auth/Session'
import { canManageBoard, isGrownUpMode, useGrownUpMode } from '../lib/board/boardAccess'
import { compressImage } from '../lib/board/compressImage'

/** Shows the parent's own photo for a card when one exists, otherwise the original pictogram. */
export function PhotoOrPictogram({ card, size = 180, editable = false, decorative = false }: { card: PictureCard; size?: number; editable?: boolean; decorative?: boolean }) {
  const { parent, isAdmin, isStaff, isTeacher, isSigner } = useSession()
  const unlocked = useGrownUpMode()
  const role = { signedIn: !!parent, isAdmin, isStaff, isTeacher, isSigner }
  /** Pictures can be changed only by a grown-up account that passed the grown-up gate (checked again in each handler). */
  const canEdit = editable && unlocked && canManageBoard(role)
  const [error, setError] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const allowedNow = () => isGrownUpMode() && canManageBoard(role)
  const save = async (f: File | undefined) => {
    if (!f || !allowedNow()) return
    setError('')
    try { const small = await compressImage(f); if (!allowedNow()) return; await savePhoto(card.photoKey, small); setVersion((v) => v + 1) }
    catch (e) { setError(e instanceof Error ? e.message : 'That picture did not work. Try another one.') }
  }

  useEffect(() => {
    let alive = true
    let made: string | null = null
    getPhoto(card.photoKey).then(async (b) => (b ?? (card.legacyPhotoKey ? await getPhoto(card.legacyPhotoKey) : undefined))).then((b) => {
      if (!alive) return
      made = b ? URL.createObjectURL(b) : null
      setUrl(made)
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [card.photoKey, card.legacyPhotoKey, version])

  return (
    <div className="stack" style={{ alignItems: 'center', gap: '.5rem' }}>
      {url ? (
        <img src={url} alt={decorative ? '' : card.label} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 18 }} />
      ) : card.place ? (
        <PlaceBadge place={card.place} size={size} />
      ) : (
        <Pictogram id={card.pictogram} label={decorative ? '' : card.label} size={size} />
      )}
      {canEdit && (
        <div className="stack" style={{ alignItems: 'center', gap: '.3rem' }}>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn small secondary" onClick={() => { if (allowedNow()) camera.current?.click() }}>
              Take a photo<span className="sr-only"> for {card.label}</span>
            </button>
            <button type="button" className="btn small secondary" onClick={() => { if (allowedNow()) input.current?.click() }}>
              {url ? 'Choose a different picture' : 'Choose a picture'}<span className="sr-only"> for {card.label}</span>
            </button>
            {url && (
              <button type="button" className="btn small secondary" onClick={async () => { if (!allowedNow()) return; await removePhoto(card.photoKey); setVersion((v) => v + 1) }}>
                Remove picture<span className="sr-only"> for {card.label}</span>
              </button>
            )}
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={`Camera for ${card.label}`} onChange={async (e) => { await save(e.target.files?.[0]); e.target.value = '' }} />
            <input ref={input} type="file" accept="image/*" hidden aria-label={`Picture file for ${card.label}`} onChange={async (e) => { await save(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
        </div>
      )}
    </div>
  )
}
