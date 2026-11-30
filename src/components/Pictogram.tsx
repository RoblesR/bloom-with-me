import type { ReactNode } from 'react'
import type { PictogramId } from '../lib/board/concepts'

/**
 * Original, hand-drawn SVG pictograms in the Bloom palette. No third-party icons,
 * logos, or trademarks. Thick rounded strokes for a calm, crayon-like look.
 */
const F = '#1E4A32', S = '#6E8F62', L = '#D7E4CB', C = '#B84332', G = '#C8922A', W = '#FFFDF8'
const stroke = { stroke: F, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

function Boy() {
  return (
    <g {...stroke}>
      <circle cx="60" cy="24" r="12" fill={G} />
      <path d="M44 42 h32 v34 h-6 v30 h-8 v-28 h-4 v28 h-8 v-30 h-6 z" fill={S} />
    </g>
  )
}
function Girl() {
  return (
    <g {...stroke}>
      <circle cx="60" cy="24" r="12" fill={G} />
      <path d="M46 26 q-6 10 2 16 M74 26 q6 10 -2 16" fill="none" />
      <path d="M50 42 h20 l14 40 h-14 v24 h-7 v-24 h-6 v24 h-7 v-24 h-14 z" fill={C} />
    </g>
  )
}

const SHAPES: Record<PictogramId, ReactNode> = {
  food: (
    <g {...stroke}>
      <path d="M18 62 h84 q-4 34 -42 34 q-38 0 -42 -34 z" fill={L} />
      <circle cx="48" cy="52" r="13" fill={C} />
      <path d="M48 39 q2 -8 9 -9" fill="none" />
      <ellipse cx="74" cy="54" rx="13" ry="8" fill={G} />
      <path d="M40 22 q4 -8 0 -14 M60 22 q4 -8 0 -14 M80 22 q4 -8 0 -14" fill="none" stroke={S} />
    </g>
  ),
  drink: (
    <g {...stroke}>
      <path d="M34 34 h52 l-7 66 h-38 z" fill={W} />
      <path d="M38 56 h44 l-4 42 h-36 z" fill="#8FB8C9" stroke="none" />
      <path d="M34 34 h52 l-7 66 h-38 z" fill="none" />
      <path d="M66 34 l10 -22 h12" fill="none" stroke={C} />
    </g>
  ),
  'restroom-boy': <Boy />,
  'restroom-girl': <Girl />,
  'restroom-any': (
    <g>
      <g transform="translate(-26 8) scale(.85)"><Boy /></g>
      <path d="M60 14 v92" stroke={F} strokeWidth={4} strokeLinecap="round" />
      <g transform="translate(44 8) scale(.85)"><Girl /></g>
    </g>
  ),
  sleep: (
    <g {...stroke}>
      <path d="M70 22 a34 34 0 1 0 28 52 a28 28 0 0 1 -28 -52 z" fill={G} />
      <path d="M22 26 h14 l-14 16 h14 M40 50 h10 l-10 11 h10" fill="none" stroke={S} />
    </g>
  ),
  play: (
    <g {...stroke}>
      <circle cx="60" cy="62" r="38" fill={C} />
      <path d="M24 52 q36 14 72 0 M30 84 q30 -26 60 0 M60 24 v76" fill="none" stroke={W} strokeWidth={5} />
      <circle cx="60" cy="62" r="38" fill="none" />
    </g>
  ),
  outside: (
    <g {...stroke}>
      <circle cx="30" cy="30" r="14" fill={G} />
      <path d="M8 104 h104" />
      <path d="M78 104 v-26" />
      <path d="M78 22 q-26 8 -24 32 q2 22 24 22 q22 0 24 -22 q2 -24 -24 -32 z" fill={S} />
    </g>
  ),
  car: (
    <g {...stroke}>
      <path d="M14 76 v-14 q0 -8 8 -9 l12 -2 l12 -18 q3 -4 8 -4 h22 q5 0 8 4 l12 18 l10 2 q8 2 8 10 v13 z" fill={C} />
      <path d="M40 51 l9 -13 h12 v13 z M67 38 h8 l9 13 h-17 z" fill={W} />
      <circle cx="36" cy="80" r="11" fill={F} /><circle cx="86" cy="80" r="11" fill={F} />
    </g>
  ),
  home: (
    <g {...stroke}>
      <path d="M18 56 l42 -36 l42 36" fill="none" />
      <path d="M28 50 v52 h64 v-52" fill={L} />
      <path d="M52 102 v-26 h16 v26 z" fill={C} />
      <rect x="36" y="58" width="12" height="12" fill={G} /><rect x="72" y="58" width="12" height="12" fill={G} />
    </g>
  ),
  school: (
    <g {...stroke}>
      <path d="M14 102 v-50 h92 v50 z" fill={L} />
      <path d="M38 52 l22 -22 l22 22" fill={G} />
      <path d="M60 30 v-16 h14 v8 h-14" fill={C} />
      <path d="M52 102 v-22 h16 v22" fill={W} />
      <rect x="22" y="62" width="14" height="12" fill={W} /><rect x="84" y="62" width="14" height="12" fill={W} />
    </g>
  ),
  help: (
    <g {...stroke}>
      <path d="M44 106 v-30 l-10 -18 q-4 -8 3 -10 q5 -1 8 5 l5 9 v-36 q0 -7 7 -7 q7 0 7 7 v-6 q0 -7 7 -7 q7 0 7 7 v6 q0 -6 7 -6 q7 0 7 7 v40 q0 16 -12 26 v13 z" fill={G} />
    </g>
  ),
  yes: (
    <g {...stroke}>
      <circle cx="60" cy="60" r="44" fill={S} />
      <path d="M38 62 l15 15 l30 -32" fill="none" stroke={W} strokeWidth={10} />
    </g>
  ),
  no: (
    <g {...stroke}>
      <circle cx="60" cy="60" r="44" fill={C} />
      <path d="M42 42 l36 36 M78 42 l-36 36" fill="none" stroke={W} strokeWidth={10} />
    </g>
  ),
  hurt: (
    <g {...stroke}>
      <g transform="rotate(-35 60 60)">
        <rect x="16" y="44" width="88" height="32" rx="16" fill={G} />
        <rect x="44" y="44" width="32" height="32" fill={W} />
        <circle cx="54" cy="54" r="1.5" fill={F} /><circle cx="66" cy="54" r="1.5" fill={F} />
        <circle cx="54" cy="66" r="1.5" fill={F} /><circle cx="66" cy="66" r="1.5" fill={F} />
      </g>
    </g>
  ),
  place: (
    <g {...stroke}>
      <path d="M20 104 v-52 h80 v52 z" fill={W} />
      <path d="M14 36 h92 l-6 18 h-80 z" fill={C} />
      <path d="M34 36 l-4 18 M54 36 l-2 18 M74 36 l2 18 M94 36 l4 18" stroke={W} />
      <path d="M50 104 v-30 h20 v30" fill={G} />
      <path d="M22 36 l6 -18 h64 l6 18" fill={L} />
    </g>
  ),
  talk: (
    <g {...stroke}>
      <path d="M16 24 h88 q6 0 6 6 v44 q0 6 -6 6 h-50 l-20 18 v-18 h-18 q-6 0 -6 -6 v-44 q0 -6 6 -6 z" fill={L} />
      <circle cx="42" cy="52" r="5" fill={F} /><circle cx="60" cy="52" r="5" fill={F} /><circle cx="78" cy="52" r="5" fill={F} />
    </g>
  ),
}

export const PICTOGRAM_LABELS: Record<PictogramId, string> = {
  food: 'Food', drink: 'Drink', 'restroom-boy': 'Boys restroom', 'restroom-girl': 'Girls restroom',
  'restroom-any': 'Restroom', sleep: 'Sleep', play: 'Play', outside: 'Outside', car: 'Car', home: 'Home',
  school: 'School', help: 'Help', yes: 'Yes', no: 'No', hurt: 'Hurt', place: 'Place', talk: 'Talk',
}

export function Pictogram({ id, label, size = 160 }: { id: PictogramId; label?: string; size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label ?? PICTOGRAM_LABELS[id]} data-pictogram={id}>
      {SHAPES[id]}
    </svg>
  )
}
