/**
 * ABC writing: the whole alphabet as capital + lowercase pairs, in order. Its own subject next to Words and
 * Numbers & Counting, with the same day-set flow. A teacher/grown-up picks how many pairs per day (5 to 15) and approves the next ones.
 * Each pair is traced as two letters on one handwriting line: the capital first, then the lowercase one (A then a, B then b, ...).
 */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

/** 'Aa', 'Bb', ... 'Zz': 26 pairs, in alphabet order. These are the "words" of the ABC subject. */
export const ABC_PAIRS: readonly string[] = LETTERS.map((u) => u + u.toLowerCase())

/** All 52 letters in the order they are written: A, a, B, b, ... Z, z. */
export const ABC_ITEMS: readonly string[] = ABC_PAIRS.flatMap((p) => p.split(''))

export const isAbcPair = (w: string) => ABC_PAIRS.includes(w)
/** "Aa" -> "A a" (for display and speech). */
export const abcPairLabel = (w: string) => w.split('').join(' ')
