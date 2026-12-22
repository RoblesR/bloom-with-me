/**
 * ABC letter rows (Ricardo, Dec 21, 2026): in ABC mode the lined tracing paper shows a whole ROW of letters at once,
 * like the letters of APPLE, so the child traces A, then B, then C ... along the same row with no wait, and only when the
 * row is finished does the next row pop up.
 *
 * Row size follows the screen: 4 letters on portrait screens (a 5-letter word like APPLE already runs almost edge to edge
 * on a portrait iPad, and 4 keeps every letter big for little fingers), 5 on landscape tablets / desktops, 3 on narrow phones.
 */
export const ABC_CAPITALS: readonly string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

/** Letters per row for a viewport. */
export function abcRowSize(width: number, height: number): number {
  const portrait = height >= width
  if (portrait) return width < 480 ? 3 : 4
  return width < 900 ? 4 : 5
}

/** Split `letters` (in alphabet order) into rows of at most `size`. */
export function groupAbcRows(letters: readonly string[], size: number): string[][] {
  const n = Math.max(1, Math.floor(size))
  const rows: string[][] = []
  for (let i = 0; i < letters.length; i += n) rows.push(letters.slice(i, i + n))
  return rows
}

/** The capital letter an ABC token stands for: 'Mm' -> 'M', 'm' -> 'M', 'M' -> 'M'; null when it is not a letter/pair. */
export function abcLetterOf(token: string): string | null {
  const t = token.trim()
  if (/^[A-Za-z]$/.test(t)) return t.toUpperCase()
  if (/^([A-Za-z])\1$/i.test(t)) return t[0].toUpperCase()
  return null
}

/** Index of the row that holds `letter`, or 0. */
export function rowIndexOfLetter(rows: readonly (readonly string[])[], letter: string): number {
  const i = rows.findIndex((r) => r.includes(letter.toUpperCase()))
  return i < 0 ? 0 : i
}
