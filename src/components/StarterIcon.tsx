import type { ReactNode } from 'react'
import type { StarterId } from '../lib/board/starters'

const F = '#1E4A32'

/** Colorful, matching pictures for the Talk board starter buttons. */
const ICONS: Record<StarterId, ReactNode> = {
  want: (
    <>
      <path d="M32 23C16 23 14 9 23 9c7 0 9 14 9 14Zm0 0c16 0 18-14 9-14-7 0-9 14-9 14Z" fill="#FFD166" />
      <rect x="12" y="29" width="40" height="28" rx="5" fill="#EF6F61" />
      <rect x="8" y="21" width="48" height="13" rx="4" fill="#F58B70" />
      <path d="M28 22h8v34h-8z" fill="#FFD166" />
    </>
  ),
  eat: (
    <>
      <ellipse cx="32" cy="47" rx="28" ry="12" fill="#FFFDF8" />
      <ellipse cx="32" cy="46" rx="20" ry="7" fill="#DCEAF0" stroke="#8FB8C9" strokeWidth="1.5" />
      <path d="M33 23c0-10 5-15 12-15s12 5 12 15Z" fill="#F4B942" />
      <path d="M31 24h28l-2 6H33z" fill="#6DBE62" />
      <rect x="33" y="30" width="24" height="8" rx="3" fill="#A9653D" />
      <path d="M32 39h26v4c0 4-3 6-6 6H38c-4 0-6-2-6-6z" fill="#F4B942" />
      <path d="M8 35c7 9 17 10 25 3l4 3c-5 14-25 16-34 1-2-4 1-9 5-7Z" fill="#FFD84D" />
      <path d="M20 20c-13-7-17 7-12 18 3 7 6 9 9 7 3-1 4-1 7 0 4 2 8-3 10-9 4-12-2-22-14-16Z" fill="#E94F45" />
      <path d="M20 21c0-6 1-9 3-12" fill="none" />
      <path d="M22 15c5-7 11-4 11-3-2 6-6 7-11 3Z" fill="#6DBE62" />
      <path d="M12 29c-1 3-1 5 0 7" fill="none" stroke="#FFFDF8" strokeWidth="2.5" />
    </>
  ),
  drink: (
    <>
      <path d="M35 17 41 5h13" fill="none" stroke="#E94F45" strokeWidth="5" />
      <path d="M13 16h36L44 57H18Z" fill="#FFFDF8" />
      <path d="M16 29h30l-3 25H19Z" fill="#43A9E0" stroke="none" />
      <path d="M13 16h36L44 57H18Z" fill="none" />
      <path d="M51 34c4 6 7 10 7 14a7 7 0 0 1-14 0c0-4 3-8 7-14Z" fill="#70C8EF" />
    </>
  ),
  watch: (
    <>
      <path d="m22 6 10 11L43 6" fill="none" />
      <path d="M20 51v7m24-7v7" fill="none" />
      <rect x="5" y="16" width="54" height="36" rx="8" fill="#F4B942" />
      <rect x="11" y="22" width="34" height="24" rx="4" fill="#43A9E0" />
      <path d="m25 28 11 6-11 6Z" fill="#FFFDF8" strokeWidth="1.5" />
      <circle cx="52" cy="29" r="2" fill="#FFFDF8" stroke="none" />
      <circle cx="52" cy="39" r="2" fill="#FFFDF8" stroke="none" />
    </>
  ),
  see: (
    <>
      <path d="M4 33C12 18 21 13 32 13s20 5 28 20c-8 15-17 20-28 20S12 48 4 33Z" fill="#FFFDF8" />
      <circle cx="32" cy="33" r="13" fill="#43A9E0" />
      <circle cx="32" cy="33" r="6.5" fill={F} />
      <circle cx="29" cy="29" r="2.8" fill="#FFFDF8" stroke="none" />
    </>
  ),
  play: (
    <>
      <circle cx="32" cy="33" r="25" fill="#FFFDF8" />
      <path d="M32 8a25 25 0 0 0-22 13c12-3 22 2 22 12 8-12 17-15 22-13A25 25 0 0 0 32 8Z" fill="#E94F45" />
      <path d="M32 33c-12 0-21 6-23 12a25 25 0 0 0 18 12c-5-10-3-17 5-24Z" fill="#43A9E0" />
      <path d="M32 33c12-5 21-2 25 3a25 25 0 0 1-15 20c3-12 0-19-10-23Z" fill="#FFD84D" />
      <circle cx="32" cy="33" r="25" fill="none" />
      <circle cx="32" cy="33" r="4" fill="#FFFDF8" />
    </>
  ),
  go: (
    <>
      <path d="M8 55c0-10 12-9 23-9 15 0 25 0 25 9" fill="none" stroke="#C8922A" strokeWidth="5" strokeDasharray="1 8" />
      <path d="M32 51S12 33 12 22a20 20 0 0 1 40 0c0 11-20 29-20 29Z" fill="#EF6F61" transform="translate(0 -2)" />
      <path d="m22 23 10-9 10 9v12H22Z" fill="#FFFDF8" strokeWidth="2" />
      <path d="M29 35v-7h6v7" fill="#F4B942" strokeWidth="1.5" />
    </>
  ),
  feel: (
    <>
      <circle cx="29" cy="30" r="24" fill="#FFD84D" />
      <circle cx="21" cy="25" r="2.8" fill={F} stroke="none" />
      <circle cx="36" cy="25" r="2.8" fill={F} stroke="none" />
      <path d="M18 35c5 9 16 9 22 0" fill="none" />
      <path d="M48 58S36 50 36 43c0-7 8-9 12-3 4-6 12-4 12 3 0 7-12 15-12 15Z" fill="#EF6F61" strokeWidth="2.5" />
    </>
  ),
}

export function StarterIcon({ id }: { id: StarterId }) {
  return (
    <svg className="talk-starter-icon" data-starter-icon={id} viewBox="0 0 64 64" width="48" height="48"
      aria-hidden="true" focusable="false" fill="none" stroke={F} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[id]}
    </svg>
  )
}
