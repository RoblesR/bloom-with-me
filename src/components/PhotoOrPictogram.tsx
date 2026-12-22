import { useEffect, useState, useSyncExternalStore } from 'react'
import { mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'
import { Pictogram } from './Pictogram'
import { getPhoto } from '../lib/board/photos'
import type { PictureCard } from '../lib/board/plan'
import { PlaceBadge } from './PlaceBadge'
import { onSharedChange, sharedMediaInText, sharedVersion } from '../lib/shared/sharedCards'
import { frontPhotoInfo } from '../lib/shared/cardPhoto'
import { builtinPhotoBlob, builtinPhotoInText } from '../lib/cards/builtinPhotos'
import { parentPictureFor, parentRoleInText } from '../lib/cards/parentPhotos'
import { useCurrentChild } from '../lib/profile/CurrentChild'

/** Shows the parent's own photo for a card when one exists, otherwise the original pictogram. */
export function PhotoOrPictogram({ card, size = 180, decorative = false }: { card: PictureCard; size?: number; decorative?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  // The shared photo is a printed card picture that already has its neon word: the card front then hides the app's own word text.
  const [printed, setPrinted] = useState(false)
  const version = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const sv = useSyncExternalStore(onSharedChange, sharedVersion, sharedVersion)
  // MOM / DAD: this student's own Mom or Dad photo, else the default 3D cartoon card (see parentPhotos.ts).
  const { child } = useCurrentChild()
  const childId = child?.id ?? null
  const parentRole = parentRoleInText(card.label)
  useEffect(() => {
    let alive = true
    let made: string | null = null
    setPrinted(false)
    if (parentRole) {
      parentPictureFor(card.label, childId).then(async (pp) => {
        if (!pp) return
        const info = pp.source === 'default' ? await frontPhotoInfo(pp.blob) : { blob: pp.blob, printed: false }
        if (!alive) return
        made = URL.createObjectURL(info.blob)
        setPrinted(info.printed)
        setUrl(made)
      })
      return () => { alive = false; if (made) URL.revokeObjectURL(made) }
    }
    getPhoto(card.photoKey).then(async (b) => (b ?? (card.legacyPhotoKey ? await getPhoto(card.legacyPhotoKey) : undefined))).then(async (b) => b).then(async (b) => {
        // A built-in picture shipped with the app (DOG: Ricardo's Frenchie puppy). Works signed out too.
        // Built-in cards are the current square cards, so they win over an older shared copy of the same card.
        if (b) return b
        const url = builtinPhotoInText(card.label)
        const bb = url ? await builtinPhotoBlob(url) : null
        if (bb) {
          const info = await frontPhotoInfo(bb)
          if (alive) setPrinted(info.printed)
          return info.blob
        }
        const sb = await sharedMediaInText(card.label, 'photo')
        if (!sb) return undefined
        const info = await frontPhotoInfo(sb)
        if (alive) setPrinted(info.printed)
        return info.blob
      }).then((b) => {
      if (!alive) return
      made = b ? URL.createObjectURL(b) : null
      setUrl(made)
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [card.photoKey, card.legacyPhotoKey, card.label, version, sv, childId, parentRole])

  return (
    <div className={`stack${printed && url ? ' printed-card-photo' : ''}`} style={{ alignItems: 'center', gap: '.5rem' }}>
      {url ? (
        <>
          {/* Card front only (CSS): a soft blurred copy of the same photo fills the card behind the photo, so the photo can be shown whole. */}
          <img className="card-photo-bg" src={url} alt="" aria-hidden="true" />
          <img className="card-photo-fg" src={url} alt={decorative ? '' : card.label} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 18 }} />
        </>
      ) : card.place ? (
        <PlaceBadge place={card.place} size={size} />
      ) : (
        <Pictogram id={card.pictogram} label={decorative ? '' : card.label} size={size} />
      )}
    </div>
  )
}
