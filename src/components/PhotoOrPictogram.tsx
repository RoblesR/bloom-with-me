import { useEffect, useRef, useState } from 'react'
import { Pictogram } from './Pictogram'
import { getPhoto, removePhoto, savePhoto } from '../lib/board/photos'
import type { PictureCard } from '../lib/board/plan'
import { PlaceBadge } from './PlaceBadge'

/** Shows the parent's own photo for a card when one exists, otherwise the original pictogram. */
export function PhotoOrPictogram({ card, size = 180, editable = false }: { card: PictureCard; size?: number; editable?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const input = useRef<HTMLInputElement>(null)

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
        <img src={url} alt={card.label} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 18 }} />
      ) : card.place ? (
        <PlaceBadge place={card.place} size={size} />
      ) : (
        <Pictogram id={card.pictogram} label={card.label} size={size} />
      )}
      {editable && (
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn small secondary" onClick={() => input.current?.click()}>
            {url ? 'Change photo' : 'Add my photo'}<span className="sr-only"> for {card.label}</span>
          </button>
          {url && (
            <button type="button" className="btn small secondary" onClick={async () => { await removePhoto(card.photoKey); setVersion((v) => v + 1) }}>
              Remove<span className="sr-only"> photo for {card.label}</span>
            </button>
          )}
          <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) { await savePhoto(card.photoKey, f); setVersion((v) => v + 1) }
            e.target.value = ''
          }} />
        </div>
      )}
    </div>
  )
}
