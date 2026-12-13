import { useEffect, useState, useSyncExternalStore } from 'react'
import { mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'
import { Pictogram } from './Pictogram'
import { getPhoto } from '../lib/board/photos'
import type { PictureCard } from '../lib/board/plan'
import { PlaceBadge } from './PlaceBadge'
import { onSharedChange, sharedMediaFor, sharedVersion } from '../lib/shared/sharedCards'
import { frontPhoto } from '../lib/shared/cardPhoto'

/** Shows the parent's own photo for a card when one exists, otherwise the original pictogram. */
export function PhotoOrPictogram({ card, size = 180, decorative = false }: { card: PictureCard; size?: number; decorative?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const version = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const sv = useSyncExternalStore(onSharedChange, sharedVersion, sharedVersion)
  useEffect(() => {
    let alive = true
    let made: string | null = null
    getPhoto(card.photoKey).then(async (b) => (b ?? (card.legacyPhotoKey ? await getPhoto(card.legacyPhotoKey) : undefined))).then(async (b) => b ?? (await sharedMediaFor(card.label, 'photo').then((sb) => (sb ? frontPhoto(sb) : null))) ?? undefined).then((b) => {
      if (!alive) return
      made = b ? URL.createObjectURL(b) : null
      setUrl(made)
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [card.photoKey, card.legacyPhotoKey, card.label, version, sv])

  return (
    <div className="stack" style={{ alignItems: 'center', gap: '.5rem' }}>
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
