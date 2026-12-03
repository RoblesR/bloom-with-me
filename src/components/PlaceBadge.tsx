import type { PlaceInfo, PlaceIcon } from '../lib/board/places'

const ICONS: Record<PlaceIcon, React.ReactNode> = {
  burger: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 44c0-12 12-20 28-20s28 8 28 20z" fill="#FFFDF8" /><path d="M20 56h60" /><path d="M24 66c8 6 44 6 52 0" /><path d="M24 76h52" />
  </g>),
  pizza: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M50 82 20 30c18-10 42-10 60 0z" fill="#FFFDF8" fillOpacity=".25" /><circle cx="42" cy="42" r="4" fill="#FFFDF8" /><circle cx="58" cy="46" r="4" fill="#FFFDF8" /><circle cx="50" cy="62" r="4" fill="#FFFDF8" />
  </g>),
  restaurant: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M32 20v22a8 8 0 0 0 8 8v30" /><path d="M24 20v22M40 20v22" /><path d="M68 20c-10 8-10 30 0 36v24" />
  </g>),
  cafe: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 38h46v20a18 18 0 0 1-18 18h-10a18 18 0 0 1-18-18z" /><path d="M68 44h6a8 8 0 0 1 0 16h-6" /><path d="M36 24c-3 4 3 6 0 10M50 24c-3 4 3 6 0 10" />
  </g>),
  park: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="50" cy="38" r="20" fill="#FFFDF8" fillOpacity=".3" /><path d="M50 58v24" /><path d="M24 84h52" />
  </g>),
  store: (<g fill="none" stroke="#FFFDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 40 26 22h48l6 18z" fill="#FFFDF8" fillOpacity=".3" /><path d="M24 40v38h52V40" /><path d="M42 78V58h16v20" />
  </g>),
}

/** Original stand-in avatar for a place: colored rounded badge + generic icon + first letter + the name as text. */
export function PlaceBadge({ place, size = 180 }: { place: PlaceInfo; size?: number }) {
  return (
    <div className="place-badge" role="img" aria-label={`${place.name}, a place`} data-testid="place-badge" style={{ width: size, minHeight: size }}>
      <div className="place-badge-art" style={{ background: place.color, width: size * 0.78, height: size * 0.78 }} aria-hidden="true">
        <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">{ICONS[place.icon]}</svg>
        <span className="place-badge-letter">{place.letter}</span>
      </div>
      <span className="place-badge-name" aria-hidden="true">{place.name}</span>
    </div>
  )
}
