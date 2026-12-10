/**
 * "Text to assignment": a teacher types a sentence like  I want the kids to learn how to say 'thank you' today
 * and the app pulls out the target word or phrase. Plain rules only (no AI service, nothing leaves the device).
 * Order: 1) quoted text, 2) the words after "say / learn / spell / practice / trace / the word ...", 3) a short leftover.
 */
const QUOTES = /["“”«»]([^"“”«»]{1,60})["“”«»]|(?:^|[\s(])['‘]([^'’]{1,60})['’](?=$|[\s.,!?;:)])/
const LEAD = /\b(?:learn(?:ing)?(?:\s+(?:to\s+)?(?:say|spell|write|trace|read|sign))?|how\s+to\s+(?:say|spell|write|trace|read|sign)|(?:to\s+)?(?:say|spell|write|trace|read|practice|practise|work\s+on|teach(?:\s+them)?)|the\s+(?:word|phrase)|new\s+word)\b\s*(?:the\s+(?:word|phrase)\s*)?/i
const TAIL = /\b(?:today|tomorrow|tonight|this\s+(?:week|morning|afternoon)|now|please|for\s+(?:today|the\s+day|class)|in\s+class|with\s+(?:me|us)|to\s+(?:the\s+)?(?:kids|students|class|children|everyone)|(?:the\s+)?(?:kids|students|children|class)\b.*)$/i
const FILLER = /^(?:i\s+want|i'd\s+like|i\s+would\s+like|we\s+want|please|let'?s|can\s+we|have)\b(?:\s+(?:the|my)\s+(?:kids|students|children|class))?(?:\s+to)?/i

const tidy = (s: string) => s.replace(/[.!?,;:]+$/g, '').replace(/\s+/g, ' ').trim()

export interface ParsedAssignment { word: string; how: 'quoted' | 'pattern' | 'fallback' | 'none' }

export function parseAssignmentText(input: string): ParsedAssignment {
  const text = input.trim().replace(/\s+/g, ' ')
  if (!text) return { word: '', how: 'none' }
  const q = QUOTES.exec(text)
  const quoted = q && tidy((q[1] ?? q[2] ?? ''))
  if (quoted) return { word: quoted, how: 'quoted' }
  // everything after the LAST "say / learn / ..." cue
  let rest = ''
  const cues = [...text.matchAll(new RegExp(LEAD.source, 'gi'))]
  if (cues.length) {
    const last = cues[cues.length - 1]
    rest = text.slice((last.index ?? 0) + last[0].length)
  }
  if (rest) {
    rest = rest.replace(/^(?:to\s+)?(?:say|spell|write|trace|read|sign)\s+/i, '')
    rest = rest.replace(TAIL, '').trim() || rest // "please" or "today" alone IS the word
    const w = tidy(rest.replace(/^(?:the\s+word\s+|the\s+phrase\s+|a\s+|an\s+)/i, ''))
    if (w) return { word: w, how: 'pattern' }
  }
  // no cue: strip the "I want the kids to" filler and trailing time words; keep it only if it is short
  const w = tidy(text.replace(FILLER, '').replace(TAIL, '').replace(/^(?:to\s+)/i, ''))
  if (w && w.split(' ').length <= 3) return { word: w, how: 'fallback' }
  return { word: '', how: 'none' }
}
