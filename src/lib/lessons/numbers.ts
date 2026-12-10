import { getStore } from '../storage/store'

/**
 * Numbers & Counting: its own subject next to the words (vocabulary / sign language) subject.
 * Starter set 1 to 5; a teacher can raise the top number (up to 20). Each number is traced as its WORD (one, two, ...)
 * with the normal tracing line; the picture is a count of dots drawn in the app (never a logo); voice and sign come
 * from the usual word flow (real signer clips only; no clip = "sign video coming soon").
 */
export const NUMBER_WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN', 'TWENTY'] as const
export const NUMBER_ES = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'] as const
export const NUMBER_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'] as const

export const NUMBERS_START = 5
export const NUMBERS_MAX = 20
export const numbersMaxKey = 'lessons:numbers-max'

/** 1..20 for a number word ("SEVEN" -> 7), else null. */
export function numberOfWord(word: string): number | null {
  const i = NUMBER_WORDS.indexOf(word.trim().toUpperCase() as typeof NUMBER_WORDS[number])
  return i >= 0 ? i + 1 : null
}
export const wordOfNumber = (n: number) => NUMBER_WORDS[n - 1]
export const clampNumbersMax = (n: unknown) => { const v = Math.round(Number(n)); return Number.isFinite(v) ? Math.min(NUMBERS_MAX, Math.max(NUMBERS_START, v)) : NUMBERS_START }
export async function getNumbersMax(): Promise<number> { const v = await getStore().get<number>(numbersMaxKey); return v == null ? NUMBERS_START : clampNumbersMax(v) }
export async function setNumbersMax(n: number): Promise<number> { const v = clampNumbersMax(n); await getStore().set(numbersMaxKey, v); return v }
/** The numbers in play: 1 up to the teacher's top number, as the words the child traces. */
export const numbersPool = (max: number): string[] => NUMBER_WORDS.slice(0, clampNumbersMax(max)).map((w) => w)
export const numberDefinition = (word: string): string | undefined => {
  const n = numberOfWord(word)
  if (!n) return undefined
  return n === 1 ? 'The number 1. It is how many noses you have.' : `The number ${n}. Count ${n} things: one, two, ... ${NUMBER_WORDS[n - 1].toLowerCase()}.`
}
