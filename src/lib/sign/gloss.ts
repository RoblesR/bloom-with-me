import defaultMap from '../../../sign-library/gloss-map.json'

/**
 * English phrase -> ASL gloss sequence.
 *
 * This is deliberately simple and editable (sign-library/gloss-map.json), not a
 * translator. Rules, in order:
 *  1. Multi-word phrases in `phrases` match longest-first.
 *  2. Words in `drop` (articles, copulas, do-support) are removed.
 *  3. Words in `words` map to their gloss; unknown words pass through UPPERCASED.
 *  4. Capitalized names that aren't in the map (e.g. "Jayden", "Rosa's") are marked
 *     for fingerspelling.
 *  5. WH-questions move the WH sign to the end (common ASL order, e.g. "WRONG WHAT").
 *     Yes/no questions are flagged so the UI can remind signers of raised eyebrows.
 * A Deaf ASL reviewer should check every phrase that ships.
 */
export interface GlossMap {
  phrases: Record<string, string>
  words: Record<string, string>
  drop: string[]
  whWords: string[]
}

export interface GlossToken {
  gloss: string
  /** Name or unknown word that should be fingerspelled when no clip exists. */
  fingerspell: boolean
  /** The original English text this token came from. */
  english: string
}

export interface GlossResult {
  tokens: GlossToken[]
  question: 'yes-no' | 'wh' | null
}

export const GLOSS_MAP: GlossMap = defaultMap as unknown as GlossMap

export function normalizeGloss(g: string): string {
  return g.trim().toUpperCase().replace(/\s+/g, '-')
}

/** Letters for fingerspelling a word: "Rosa's" -> ["R","O","S","A","S"]. */
export function fingerspellLetters(word: string): string[] {
  return word.toUpperCase().replace(/[^A-Z]/g, '').split('')
}

export function toGloss(phrase: string, map: GlossMap = GLOSS_MAP): GlossResult {
  const trimmed = phrase.trim()
  const isQuestion = trimmed.endsWith('?')
  const raw = trimmed.replace(/[?.!,;:]+/g, ' ').split(/\s+/).filter(Boolean)
  const lower = raw.map((w) => w.toLowerCase())
  const phraseKeys = Object.keys(map.phrases).sort((a, b) => b.split(' ').length - a.split(' ').length)
  const drop = new Set(map.drop)
  const tokens: GlossToken[] = []

  for (let i = 0; i < raw.length; ) {
    const hit = phraseKeys.find((k) => {
      const parts = k.split(' ')
      return parts.every((p, j) => lower[i + j] === p)
    })
    if (hit) {
      const n = hit.split(' ').length
      const english = raw.slice(i, i + n).join(' ')
      for (const g of map.phrases[hit].split(/[\s,]+/).filter(Boolean)) tokens.push({ gloss: g, fingerspell: false, english })
      i += n
      continue
    }
    const w = lower[i]
    const original = raw[i]
    i++
    if (drop.has(w)) continue
    const mapped = map.words[w]
    if (mapped) { tokens.push({ gloss: mapped, fingerspell: false, english: original }); continue }
    // i was already advanced: i > 1 means this wasn't the sentence's first word
    const isName = /^[A-Z]/.test(original) && i > 1
    tokens.push({ gloss: original.toUpperCase().replace(/[^A-Z0-9-]/g, ''), fingerspell: isName, english: original })
  }

  const wh = new Set(map.whWords)
  let question: GlossResult['question'] = null
  if (isQuestion) {
    const whIdx = tokens.findIndex((t) => wh.has(t.gloss))
    if (whIdx >= 0) {
      question = 'wh'
      const [whTok] = tokens.splice(whIdx, 1)
      tokens.push(whTok)
    } else {
      question = 'yes-no'
    }
  }
  return { tokens: tokens.filter((t) => t.gloss), question }
}
