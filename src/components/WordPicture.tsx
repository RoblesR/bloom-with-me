import { onSharedChange, sharedMediaFor, sharedVersion } from '../lib/shared/sharedCards'
import { frontPhotoInfo } from '../lib/shared/cardPhoto'
import { numberOfWord } from '../lib/lessons/numbers'
import { NumberPicture } from './NumberPicture'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Pictogram, PICTOGRAM_LABELS } from './Pictogram'
import { getPhoto } from '../lib/board/photos'
import { mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'
import { phrasePhotoKey, photoKey } from '../lib/board/plan'
import { pictogramFor } from '../lib/board/concepts'
import { builtinPhotoBlob, builtinPhotoInText, restroomCardUrl } from '../lib/cards/builtinPhotos'
import { useViewerSex } from '../lib/board/boardAccess'
import { parentPictureFor, parentRoleForWord } from '../lib/cards/parentPhotos'
import { isAbcPair } from '../lib/lessons/abc'
import { useCurrentChild } from '../lib/profile/CurrentChild'

const F = '#1E4A32', S = '#6E8F62', C = '#B84332', G = '#C8922A', W = '#FFFDF8'
const stroke = { stroke: F, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

/** Original smiling apple — Bloom palette, not clip art. */
function Apple({ label, size }: { label: string; size: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} data-pictogram="apple">
      <g {...stroke}>
        <path d="M60 28 c-22 2 -38 24 -38 48 c0 26 16 38 38 38 c22 0 38 -12 38 -38 c0 -24 -16 -46 -38 -48 z" fill={C} />
        <path d="M60 28 c-8 14 -4 24 0 28 c4 -4 8 -14 0 -28 z" fill="#8B2A22" stroke="none" />
        <path d="M60 22 v-8" />
        <path d="M60 22 q18 -14 28 4 q-16 8 -28 4 z" fill={S} />
        <path d="M44 64 q8 10 16 0" fill="none" stroke={W} strokeWidth={4} />
        <circle cx="46" cy="54" r="3.2" fill={W} stroke="none" />
        <circle cx="70" cy="54" r="3.2" fill={W} stroke="none" />
        <path d="M52 72 q8 8 16 0" fill="none" stroke={W} strokeWidth={4} />
        <ellipse cx="40" cy="48" rx="6" ry="3" fill={G} stroke="none" opacity="0.7" />
      </g>
    </svg>
  )
}

function Dog({ label, size }: { label: string; size: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} data-pictogram="dog">
      <g {...stroke}>
        <path d="M28 58 q8 -28 32 -28 q24 0 32 28 v28 q0 12 -16 12 h-32 q-16 0 -16 -12 z" fill={G} />
        <path d="M36 40 l-16 -18 q-2 20 10 28" fill={C} />
        <path d="M84 40 l16 -18 q2 20 -10 28" fill={C} />
        <circle cx="50" cy="62" r="3.5" fill={F} stroke="none" />
        <circle cx="70" cy="62" r="3.5" fill={F} stroke="none" />
        <path d="M56 74 q4 6 8 0" fill="none" />
        <ellipse cx="60" cy="72" rx="5" ry="3.5" fill={C} stroke="none" />
      </g>
    </svg>
  )
}

function Cat({ label, size }: { label: string; size: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} data-pictogram="cat">
      <g {...stroke}>
        <circle cx="60" cy="66" r="32" fill={G} />
        <path d="M32 58 l8 -32 l22 20 z M88 58 l-8 -32 l-22 20 z" fill={C} />
        <circle cx="48" cy="64" r="3.5" fill={F} stroke="none" />
        <circle cx="72" cy="64" r="3.5" fill={F} stroke="none" />
        <path d="M60 70 l-6 8 h12 z" fill={C} stroke="none" />
        <path d="M54 82 q6 6 12 0" fill="none" />
        <path d="M28 70 h-16 M28 78 h-14 M92 70 h16 M92 78 h14" fill="none" stroke={S} />
      </g>
    </svg>
  )
}

/**
 * Original pictures for the word card. Known words get a dedicated drawing; everything
 * else reuses the board pictogram for that idea. No third-party or generated art.
 */
/** Picture keys for a homework word: the Talk board phrase key first, then its own word key. */
export const wordPictureKeys = (word: string) => [phrasePhotoKey(word), `word-${photoKey(word)}`]

export function WordPicture({ word, size = 160 }: { word: string; size?: number }) {
  const label = word.trim() || 'word'
  // MOM / DAD: this student's own Mom or Dad photo, else the default 3D cartoon card (see parentPhotos.ts).
  const { child } = useCurrentChild()
  const childId = child?.id ?? null
  const sex = useViewerSex()
  const restroom = restroomCardUrl(word, sex)
  // A grown-up's own picture for this word (same storage as the Talk board card), if there is one.
  const version = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const sv = useSyncExternalStore(onSharedChange, sharedVersion, sharedVersion)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  // Shared photo is a printed card picture with its own neon word: the word card front then hides the app's letter text.
  const [printed, setPrinted] = useState(false)
  useEffect(() => {
    let alive = true
    let made: string | null = null
    setPrinted(false)
    ;(async () => {
      if (parentRoleForWord(word)) {
        const pp = await parentPictureFor(word, childId)
        if (pp) {
          const info = pp.source === 'default' ? await frontPhotoInfo(pp.blob) : { blob: pp.blob, printed: false }
          made = URL.createObjectURL(info.blob)
          if (alive) { setPrinted(info.printed); setPhotoUrl(made) }
          return
        }
      }
      for (const k of wordPictureKeys(word)) {
        const b = await getPhoto(k)
        if (b) { made = URL.createObjectURL(b); break }
      }
      // A built-in picture shipped with the app (DOG: Ricardo's Frenchie puppy). Works signed out too.
      // Built-in cards are the current square cards, so they win over an older shared copy of the same card (e.g. the old tall APPLE / AVOCADO).
      // builtinPhotoInText also finds the picture a Talk board starter phrase is about ("Time for school." -> SCHOOL).
      { const url = restroom ?? builtinPhotoInText(word); const bb = url ? await builtinPhotoBlob(url) : null; if (bb) { const info = await frontPhotoInfo(bb); made = URL.createObjectURL(info.blob); if (alive) setPrinted(info.printed) } }
      if (!made) { const sb = await sharedMediaFor(word, 'photo'); if (sb) { const info = await frontPhotoInfo(sb); made = URL.createObjectURL(info.blob); if (alive) setPrinted(info.printed) } }
      if (alive) setPhotoUrl(made)
    })()
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [word, version, sv, childId, restroom])
  if (photoUrl) return <><img className="card-photo-bg" src={photoUrl} alt="" aria-hidden="true" /><img className="card-photo-fg" src={photoUrl} alt={label} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 18 }} data-testid="word-photo" />{printed && <span className="printed-card-photo" hidden aria-hidden="true" />}</>
  // Alphabet pair Aa–Zz: a clear letter card with the capital and the lowercase letter.
  if (isAbcPair(word.trim())) {
    const [cap, low] = word.trim().split('')
    return (
      <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`Letter ${cap}, capital ${cap} and small ${low}`} data-testid="abc-pair-card">
        <rect x="6" y="6" width="108" height="108" rx="18" fill="#FFFDF8" stroke="#C8922A" strokeWidth="5" />
        <text x="40" y="80" textAnchor="middle" fontFamily="'Andika', 'Comic Sans MS', sans-serif" fontSize="62" fontWeight="700" fill="#1E4A32">{cap}</text>
        <text x="84" y="80" textAnchor="middle" fontFamily="'Andika', 'Comic Sans MS', sans-serif" fontSize="54" fontWeight="700" fill="#C4473A">{low}</text>
        <line x1="18" y1="92" x2="102" y2="92" stroke="#C4473A" strokeWidth="2.5" />
      </svg>
    )
  }
  const num = numberOfWord(word)
  if (num) return <NumberPicture n={num} size={size} label={label} />
  const key = word.toUpperCase().replace(/[^A-Z]/g, '')
  if (key === 'APPLE') return <Apple label={label} size={size} />
  if (key === 'DOG') return <Dog label={label} size={size} />
  if (key === 'CAT') return <Cat label={label} size={size} />
  const id = pictogramFor(word, sex)
  return <Pictogram id={id} label={label} size={size} />
}

export { PICTOGRAM_LABELS }
