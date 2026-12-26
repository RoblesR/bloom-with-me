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
    <g fill="#FFFFFF">
      <circle cx="60" cy="26.5" r="9.5" />
      <path d="M49 39.5h22c5 0 8 3 8.5 8l1 25c.2 3-2 5-4.5 5s-4.5-2-4.5-5L70 53v48.5c0 3-2 4.5-4.5 4.5S61 104.5 61 102V77h-2v25c0 2.5-2 4-4.5 4S50 104.5 50 101.5V53l-1.5 19.5c0 3-2 5-4.5 5s-4.7-2-4.5-5l1-25c.5-5 3.5-8 8.5-8z" />
    </g>
  )
}
function Girl() {
  return (
    <g fill="#FFFFFF">
      <circle cx="60" cy="26.5" r="9.5" />
      <path d="M52 39.5h16c2 0 3 1 3.7 3L81 82H69v20c0 2.5-1.5 4-4 4s-4-1.5-4-4V82h-2v20c0 2.5-1.5 4-4 4s-4-1.5-4-4V82H39l9.3-39.5c.7-2 1.7-3 3.7-3z" />
      <path d="M43.5 44 35 69M76.5 44 85 69" fill="none" stroke="#FFFFFF" strokeWidth="7.5" strokeLinecap="round" />
    </g>
  )
}

function RestroomSign({ kind }: { kind: 'boy' | 'girl' | 'any' }) {
  return (
    <g>
      <rect x="3" y="3" width="114" height="114" rx="16" fill="#0066CC" stroke="#FFFFFF" strokeWidth="3.5" />
      <rect x="8" y="8" width="104" height="104" rx="12" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
      {kind === 'boy' && <Boy />}
      {kind === 'girl' && <Girl />}
      {kind === 'any' && (
        <>
          <g transform="translate(36.5 60) scale(.76) translate(-60 -61)"><Boy /></g>
          <path d="M60 33v54" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <g transform="translate(83.5 60) scale(.76) translate(-60 -61)"><Girl /></g>
        </>
      )}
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
  'restroom-boy': <RestroomSign kind="boy" />,
  'restroom-girl': <RestroomSign kind="girl" />,
  'restroom-any': <RestroomSign kind="any" />,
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
  apple: (
    <g {...stroke}>
      <path d="M60 28 c-22 2 -38 24 -38 48 c0 26 16 38 38 38 c22 0 38 -12 38 -38 c0 -24 -16 -46 -38 -48 z" fill={C} />
      <path d="M60 22 v-10" />
      <path d="M60 22 q16 -12 26 4 q-14 8 -26 4 z" fill={S} />
      <path d="M46 64 q7 10 14 0" fill="none" stroke={W} strokeWidth={4} />
      <circle cx="46" cy="54" r="3" fill={W} stroke="none" />
      <circle cx="70" cy="54" r="3" fill={W} stroke="none" />
      <path d="M52 74 q8 8 16 0" fill="none" stroke={W} strokeWidth={4} />
    </g>
  ),
  banana: (
    <g {...stroke}>
      <path d="M28 30 q-4 8 4 16 q22 40 62 52 q8 2 10 -6 q-36 -10 -58 -50 q-4 -8 -18 -12 z" fill={G} />
      <path d="M30 28 q8 4 6 12" fill="none" />
    </g>
  ),
  orange: (
    <g {...stroke}>
      <circle cx="60" cy="68" r="34" fill="#D9782A" />
      <path d="M60 34 q8 -16 22 -14" fill="none" />
      <path d="M60 34 q-4 -14 -16 -8 q8 10 16 8 z" fill={S} />
      <path d="M46 62 q14 6 28 -2" fill="none" stroke={W} strokeWidth={3} />
    </g>
  ),
  grapes: (
    <g {...stroke}>
      <path d="M60 16 v18" />
      <path d="M60 22 q14 -10 22 2" fill={S} />
      <circle cx="48" cy="52" r="12" fill="#6B3A8C" />
      <circle cx="70" cy="52" r="12" fill="#6B3A8C" />
      <circle cx="59" cy="68" r="12" fill="#5A2E78" />
      <circle cx="42" cy="74" r="11" fill="#6B3A8C" />
      <circle cx="76" cy="74" r="11" fill="#6B3A8C" />
      <circle cx="59" cy="88" r="11" fill="#5A2E78" />
    </g>
  ),
  carrot: (
    <g {...stroke}>
      <path d="M60 40 l16 62 h-32 z" fill="#E07030" />
      <path d="M60 40 l-6 -22 M60 40 l6 -22 M60 40 l0 -24" fill="none" stroke={S} />
      <path d="M52 58 l16 6 M50 74 l18 6" fill="none" stroke={W} strokeWidth={3} />
    </g>
  ),
  broccoli: (
    <g {...stroke}>
      <path d="M52 70 h16 v34 h-16 z" fill={S} />
      <circle cx="44" cy="52" r="18" fill="#3F7A45" />
      <circle cx="76" cy="52" r="18" fill="#3F7A45" />
      <circle cx="60" cy="38" r="20" fill="#4A8A50" />
    </g>
  ),
  /* Generic restaurant / fast-food place. Never a brand logo. */
  restaurant: (
    <g {...stroke}>
      <path d="M18 104 v-48 h84 v48 z" fill={W} />
      <path d="M12 56 h96 l-8 12 h-80 z" fill={C} />
      <path d="M50 104 v-28 h20 v28" fill={G} />
      <path d="M28 36 h16 v20 M36 36 v20 M52 28 c0 16 16 16 16 0 v28" fill="none" />
      <circle cx="86" cy="76" r="8" fill={G} />
    </g>
  ),
  park: (
    <g {...stroke}>
      <path d="M8 104 h104" />
      <path d="M36 104 v-28" />
      <path d="M36 48 q-22 8 -20 28 q2 16 20 16 q18 0 20 -16 q2 -20 -20 -28 z" fill={S} />
      <circle cx="88" cy="36" r="16" fill={G} />
      <path d="M78 104 v-24 h24 v8" fill="none" />
    </g>
  ),
  store: (
    <g {...stroke}>
      <path d="M16 104 v-44 h88 v44 z" fill={L} />
      <path d="M16 60 l16 -20 h56 l16 20 z" fill={C} />
      <path d="M52 104 v-24 h20 v24" fill={W} />
      <rect x="28" y="72" width="16" height="14" fill={G} />
      <rect x="80" y="72" width="16" height="14" fill={G} />
    </g>
  ),
  dog: (
    <g {...stroke}>
      <path d="M28 58 q8 -28 32 -28 q24 0 32 28 v28 q0 12 -16 12 h-32 q-16 0 -16 -12 z" fill={G} />
      <path d="M36 40 l-16 -16 q-2 18 10 26" fill={C} />
      <path d="M84 40 l16 -16 q2 18 -10 26" fill={C} />
      <circle cx="50" cy="62" r="3.5" fill={F} stroke="none" />
      <circle cx="70" cy="62" r="3.5" fill={F} stroke="none" />
      <ellipse cx="60" cy="72" rx="5" ry="3.5" fill={C} stroke="none" />
      <path d="M56 80 q4 6 8 0" fill="none" />
    </g>
  ),
  cat: (
    <g {...stroke}>
      <circle cx="60" cy="66" r="32" fill={G} />
      <path d="M32 58 l8 -32 l22 20 z M88 58 l-8 -32 l-22 20 z" fill={C} />
      <circle cx="48" cy="64" r="3.5" fill={F} stroke="none" />
      <circle cx="72" cy="64" r="3.5" fill={F} stroke="none" />
      <path d="M60 70 l-6 8 h12 z" fill={C} stroke="none" />
      <path d="M54 82 q6 6 12 0" fill="none" />
      <path d="M28 70 h-16 M92 70 h16" fill="none" stroke={S} />
    </g>
  ),
  bird: (
    <g {...stroke}>
      <ellipse cx="58" cy="66" rx="30" ry="22" fill={G} />
      <circle cx="84" cy="54" r="14" fill={G} />
      <path d="M96 54 l16 4 l-16 4 z" fill={C} stroke="none" />
      <circle cx="88" cy="50" r="2.5" fill={F} stroke="none" />
      <path d="M40 66 q-24 -20 -20 -36" fill="none" />
      <path d="M58 86 l-6 16 M66 86 l6 16" />
    </g>
  ),
  fish: (
    <g {...stroke}>
      <ellipse cx="58" cy="60" rx="32" ry="20" fill="#5B8FA8" />
      <path d="M28 60 l-16 -16 v32 z" fill="#4A7A92" />
      <circle cx="76" cy="54" r="3" fill={F} stroke="none" />
      <path d="M58 48 q8 12 0 24" fill="none" stroke={W} strokeWidth={3} />
    </g>
  ),
  horse: (
    <g {...stroke}>
      <path d="M24 88 l10 -28 h36 l12 28" fill={G} />
      <path d="M70 60 l20 -16 l6 8 l-10 20 z" fill={G} />
      <path d="M24 88 v16 M40 88 v16 M62 88 v16 M78 88 v16" />
      <path d="M90 44 l-4 -14" />
      <circle cx="92" cy="42" r="3" fill={F} stroke="none" />
      <path d="M70 46 q-10 -16 -22 -8" fill="none" stroke={C} />
    </g>
  ),
  cow: (
    <g {...stroke}>
      <path d="M22 70 h58 v28 h-58 z" fill={W} />
      <circle cx="28" cy="78" r="7" fill={F} />
      <circle cx="62" cy="88" r="8" fill={F} />
      <path d="M80 70 l18 -10 v20 z" fill={W} />
      <path d="M22 98 v12 M40 98 v12 M60 98 v12 M76 98 v12" />
      <circle cx="96" cy="58" r="3" fill={F} stroke="none" />
      <path d="M86 62 h-10 v8 h16" fill={G} />
    </g>
  ),
}

export const PICTOGRAM_LABELS: Record<PictogramId, string> = {
  food: 'Food', drink: 'Drink', 'restroom-boy': 'Boys restroom', 'restroom-girl': 'Girls restroom',
  'restroom-any': 'Restroom (boys and girls)', sleep: 'Sleep', play: 'Play', outside: 'Outside', car: 'Car', home: 'Home',
  school: 'School', help: 'Help', yes: 'Yes', no: 'No', hurt: 'Hurt', place: 'Place', talk: 'Talk',
  apple: 'Apple', banana: 'Banana', orange: 'Orange', grapes: 'Grapes', carrot: 'Carrot', broccoli: 'Broccoli',
  restaurant: 'Restaurant', park: 'Park', store: 'Store',
  dog: 'Dog', cat: 'Cat', bird: 'Bird', fish: 'Fish', horse: 'Horse', cow: 'Cow',
}

export function Pictogram({ id, label, size = 160 }: { id: PictogramId; label?: string; size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} preserveAspectRatio={id.startsWith('restroom-') ? "xMidYMid meet" : "xMidYMid slice"} role="img" aria-label={label ?? PICTOGRAM_LABELS[id]} data-pictogram={id}>
      {SHAPES[id]}
    </svg>
  )
}
