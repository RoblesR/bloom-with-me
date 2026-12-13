/**
 * A number drawn in the app: the numeral and that many dots in rows of five (so 5 is one full row, 7 is a row and two).
 * Original shapes only: no logos, no stock art.
 */
export function NumberPicture({ n, size = 160, label }: { n: number; size?: number; label?: string }) {
  const rows = Math.ceil(n / 5)
  const cell = 22
  const dotsH = rows * cell
  const w = 5 * cell + 8
  const h = 52 + dotsH + 8
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" width={size} height={(size * h) / w} role="img" aria-label={label ?? `${n} ${n === 1 ? 'dot' : 'dots'}`} data-testid="number-picture" data-count={n}>
      <rect x="1" y="1" width={w - 2} height={h - 2} rx="14" fill="#fff8e1" stroke="#f2b84b" strokeWidth="2" />
      <text x={w / 2} y="40" textAnchor="middle" fontSize="40" fontWeight="800" fill="#7a3b00" fontFamily="system-ui, sans-serif">{n}</text>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} data-testid="number-dot" cx={4 + cell / 2 + (i % 5) * cell} cy={52 + cell / 2 + Math.floor(i / 5) * cell} r="8" fill={i < 5 ? '#e5484d' : '#3a7bd5'} />
      ))}
    </svg>
  )
}
