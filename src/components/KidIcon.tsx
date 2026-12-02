/** Original hand-drawn kid figure for the sign-in entry point. Brand colors, not a logo. */
export function KidIcon({ size = 120 }: { size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="#D7E4CB" />
      <ellipse cx="60" cy="92" rx="28" ry="18" fill="#1E4A32" />
      <ellipse cx="60" cy="88" rx="24" ry="16" fill="#6E8F62" />
      <circle cx="60" cy="48" r="26" fill="#F4EFE4" stroke="#1E4A32" strokeWidth="3" />
      <path d="M38 48c2-16 14-24 22-24 10 0 18 6 22 16" fill="none" stroke="#1E4A32" strokeWidth="5" strokeLinecap="round" />
      <circle cx="51" cy="48" r="3.2" fill="#1E4A32" />
      <circle cx="69" cy="48" r="3.2" fill="#1E4A32" />
      <path d="M50 60c3 7 17 7 20 0" fill="none" stroke="#B84332" strokeWidth="3" strokeLinecap="round" />
      <circle cx="44" cy="56" r="4" fill="#F4EFE4" stroke="#C8922A" strokeWidth="2" />
      <circle cx="76" cy="56" r="4" fill="#F4EFE4" stroke="#C8922A" strokeWidth="2" />
    </svg>
  )
}
