/**
 * Detects "X or Y" (and "X, Y, or Z") choice questions so each option can get
 * its own big tappable picture card.
 *
 *   "Do you want to go to McDonald's or Burger King?"
 *     -> { prompt: "Do you want to go to", options: ["McDonald's", "Burger King"] }
 */
export interface ChoiceParse {
  prompt: string
  options: string[]
}

/** Words after which the first option starts ("go to ___", "want ___"). */
const ANCHORS = new Set([
  'to', 'the', 'a', 'an', 'some', 'want', 'have', 'eat', 'drink', 'wear', 'play', 'watch', 'go',
  'at', 'with', 'like', 'prefer', 'need', 'get', 'pick', 'choose', 'read', 'visit', 'see', 'is', 'it',
])
const LEADING_FILLER = /^(the|a|an|to|some|go to|at)\s+/i
const TRAILING_FILLER = /\s+(today|tonight|now|please|first|instead|later)$/i

function clean(option: string): string {
  let o = option.trim().replace(/^[,\s]+|[,\s]+$/g, '')
  let prev = ''
  while (prev !== o) {
    prev = o
    o = o.replace(LEADING_FILLER, '').replace(TRAILING_FILLER, '').trim()
  }
  return o
}

export function parseChoices(phrase: string): ChoiceParse | null {
  const text = phrase.trim().replace(/[?.!]+$/, '').trim()
  if (!/\bor\b/i.test(text)) return null
  if (/\bor not\b/i.test(text)) return null // "Do you want more or not?" is a yes/no question
  const parts = text.split(/\s+or\s+/i)
  if (parts.length < 2) return null

  const segs = parts[0].split(',')
  const head = segs[0].trim()
  const listed = segs.slice(1).map(clean).filter(Boolean)

  const headWords = head.split(/\s+/)
  let anchorIdx = -1
  for (let i = headWords.length - 2; i >= 0; i--) {
    if (ANCHORS.has(headWords[i].toLowerCase())) { anchorIdx = i; break }
  }
  const firstStart = anchorIdx >= 0 ? anchorIdx + 1 : headWords.length - 1
  const first = clean(headWords.slice(firstStart).join(' '))
  const prompt = headWords.slice(0, firstStart).join(' ').trim()

  const rest = parts.slice(1).flatMap((p) => p.split(',')).map(clean).filter(Boolean)
  const options = [first, ...listed, ...rest].filter(Boolean)
  if (options.length < 2) return null
  // de-duplicate, case-insensitive
  const seen = new Set<string>()
  const unique = options.filter((o) => (seen.has(o.toLowerCase()) ? false : (seen.add(o.toLowerCase()), true)))
  return unique.length >= 2 ? { prompt, options: unique } : null
}
