import { LANGUAGES } from '../i18n/languages'
import { pickVoiceFor, speechAvailable, stopSpeaking, voicesReady } from '../i18n/voice'

/** Slower than the usual kid rate so children can follow a flipped flashcard definition word by word. */
export const READ_ALOUD_RATE = 0.62

export interface DefToken { text: string; word: boolean; start: number }

/** Split a definition into word and gap tokens, keeping every character so the text reads exactly the same. */
export function tokenizeDefinition(def: string): DefToken[] {
  const out: DefToken[] = []
  const re = /\S+/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(def))) {
    if (m.index > last) out.push({ text: def.slice(last, m.index), word: false, start: last })
    out.push({ text: m[0], word: /[\p{L}\p{N}]/u.test(m[0]), start: m.index })
    last = m.index + m[0].length
  }
  if (last < def.length) out.push({ text: def.slice(last), word: false, start: last })
  return out
}

/** Index (counting only word tokens) of the word being spoken at character offset \`charIndex\`. */
export function wordIndexAtChar(tokens: DefToken[], charIndex: number): number | null {
  const words = tokens.filter((t) => t.word)
  if (!words.length) return null
  let idx = -1
  for (let i = 0; i < words.length; i++) {
    if (words[i].start <= charIndex) idx = i
    else break
  }
  // Offset before the first word (e.g. an opening quote): light up the first word.
  return idx < 0 ? 0 : idx
}

/**
 * Word index for a boundary event at \`charIndex\`.
 * Chrome (ChromeOS / some Android builds) also fires "word" boundary events on the blank space BEFORE a word; that
 * space belongs to the word that follows, so step over spaces / punctuation to the next word instead of lighting the
 * previous one again.
 */
export function wordIndexForBoundary(def: string, tokens: DefToken[], charIndex: number): number | null {
  if (!Number.isFinite(charIndex) || charIndex < 0) return null
  const words = tokens.filter((t) => t.word)
  if (!words.length) return null
  let at = Math.floor(charIndex)
  // Past the end of the text: the engine is done; stay on the last word.
  if (at >= def.length) return words.length - 1
  while (at < def.length && !/[\p{L}\p{N}]/u.test(def[at])) at++
  if (at >= def.length) return words.length - 1
  return wordIndexAtChar(tokens, at)
}

/** How long to wait after speech starts before the fallback timer takes over on devices that send no word events. */
export const BOUNDARY_WAIT_MS = 260
/** If the browser never fires onstart, the fallback starts this long after speak(). */
export const NO_START_GRACE_MS = 400
/** Rough per-character speaking time at rate 1 (ms), plus a small fixed time per word. */
const MS_PER_CHAR = 44
const MS_PER_WORD = 55
/** If onboundary events stop for this long mid-read, the fallback timer carries on from the current word. */
const BOUNDARY_STALL_MIN_MS = 1400

export interface ReadAloudHandle { cancel: () => void }

/** Monotonic id of the newest read session; older sessions can never touch the highlight again. */
let latestRun = 0

const wordMs = (text: string) => {
  const pause = /[.!?…]["'”’)]?$/.test(text) ? 170 : /[,;:]["'”’)]?$/.test(text) ? 90 : 0
  return (MS_PER_WORD + text.replace(/[^\p{L}\p{N}]/gu, '').length * MS_PER_CHAR + pause) / READ_ALOUD_RATE
}

/**
 * Read a flashcard definition aloud in English at the kid-friendly rate, reporting the word being spoken
 * (index among the word tokens) through onWord, so each word can light up like a finger under it.
 *
 * Rules that keep the highlight moving forward on every phone / tablet:
 * - Each read is a session. Starting a new read (or cancelling) ends the old session: its timers are cleared and any
 *   late onboundary / onend / onerror it still fires is ignored.
 * - The highlight only ever moves forward within one read (never backwards).
 * - Word 0 lights up as soon as speech starts. If no word-boundary event arrives shortly after, a timer steps through
 *   every word in order, paced by word length and punctuation.
 * - The moment a real word-boundary event arrives, the timer is stopped, so the two never fight.
 * - If boundary events stop coming part-way through, the timer carries on forward from the current word.
 * onWord(null) is sent when speech ends or fails (not on cancel, so callers can clear their own state).
 */
export function readDefinitionAloud(def: string, onWord: (i: number | null) => void): ReadAloudHandle {
  const tokens = tokenizeDefinition(def)
  const words = tokens.filter((t) => t.word)
  const run = ++latestRun
  let cancelled = false
  let ended = false
  let fallbackStart: ReturnType<typeof setTimeout> | undefined
  let step: ReturnType<typeof setTimeout> | undefined
  let stall: ReturnType<typeof setTimeout> | undefined
  let fallbackRunning = false
  let nextFallback = 0
  let current = -1
  let utterance: SpeechSynthesisUtterance | null = null

  const live = () => !cancelled && !ended && run === latestRun
  const clearTimers = () => {
    if (fallbackStart !== undefined) clearTimeout(fallbackStart)
    if (step !== undefined) clearTimeout(step)
    if (stall !== undefined) clearTimeout(stall)
    fallbackStart = step = stall = undefined
    fallbackRunning = false
  }
  /** Light word i, but only if it is ahead of the word already lit. */
  const light = (i: number) => {
    if (!live()) return
    const idx = Math.min(i, words.length - 1)
    if (idx <= current) return
    current = idx
    onWord(idx)
  }
  const finish = () => {
    if (!live()) return
    ended = true
    clearTimers()
    onWord(null)
  }

  const scheduleStep = () => {
    if (!live() || !fallbackRunning) return
    if (nextFallback >= words.length) return
    // Stay on the word being said for as long as that word takes, then move to the next one.
    const dur = wordMs(words[Math.max(0, nextFallback - 1)].text)
    step = setTimeout(() => {
      step = undefined
      if (!live() || !fallbackRunning) return
      light(nextFallback)
      nextFallback++
      scheduleStep()
    }, dur)
  }
  /** Start (or resume) the timed walk from the word after the one currently lit. */
  const runFallback = () => {
    fallbackStart = undefined
    if (!live() || !words.length) return
    if (stall !== undefined) { clearTimeout(stall); stall = undefined }
    fallbackRunning = true
    if (current < 0) { light(0); nextFallback = 1 }
    else nextFallback = Math.max(nextFallback, current + 1)
    scheduleStep()
  }
  const armFallback = (delay: number) => {
    if (!live() || fallbackRunning) return
    if (fallbackStart !== undefined) clearTimeout(fallbackStart)
    fallbackStart = setTimeout(runFallback, delay)
  }
  /** Boundary events went quiet: let the timer continue forward from where the voice is. */
  const armStallWatch = () => {
    if (stall !== undefined) clearTimeout(stall)
    const wait = Math.max(BOUNDARY_STALL_MIN_MS, (current >= 0 ? wordMs(words[current].text) : 0) * 2.5)
    stall = setTimeout(() => {
      stall = undefined
      if (!live() || current >= words.length - 1) return
      runFallback()
    }, wait)
  }

  if (!speechAvailable() || !def.trim() || typeof SpeechSynthesisUtterance === 'undefined' || !words.length) {
    return { cancel: () => { cancelled = true; clearTimers() } }
  }
  stopSpeaking()
  const synth = window.speechSynthesis
  const start = (withVoice: boolean) => {
    if (!live()) return
    const s = new SpeechSynthesisUtterance(def)
    utterance = s
    s.rate = READ_ALOUD_RATE
    s.pitch = 1.05
    s.volume = 1
    const voice = withVoice ? pickVoiceFor('en', synth.getVoices()) : undefined
    s.lang = voice?.lang ?? LANGUAGES.en.voiceLangs[0]
    if (voice) s.voice = voice
    const mine = () => live() && utterance === s
    s.onstart = () => {
      if (!mine()) return
      light(0)
      armFallback(BOUNDARY_WAIT_MS)
    }
    s.onboundary = (e: SpeechSynthesisEvent) => {
      if (!mine()) return
      if (e.name && e.name !== 'word') return
      const idx = wordIndexForBoundary(def, tokens, e.charIndex)
      if (idx === null) return
      // A real word event: the timer must stop so the two never fight.
      if (fallbackStart !== undefined) { clearTimeout(fallbackStart); fallbackStart = undefined }
      if (step !== undefined) { clearTimeout(step); step = undefined }
      fallbackRunning = false
      light(idx)
      armStallWatch()
    }
    s.onend = () => {
      if (!mine()) return
      // If speech ended before the highlight reached the final word (common on Android Chrome where onboundary
      // doesn't fire or skips the last word), swiftly walk through the remaining words so the last word always lights up.
      if (current < words.length - 1 && (fallbackRunning || current >= words.length - 3)) {
        clearTimers()
        const catchUp = () => {
          if (!live()) return
          const next = current + 1
          light(next)
          if (next < words.length - 1) {
            step = setTimeout(catchUp, 110)
          } else {
            step = setTimeout(() => { step = undefined; finish() }, 240)
          }
        }
        catchUp()
        return
      }
      finish()
    }
    s.onerror = (e) => {
      if (!mine()) return
      const why = (e as { error?: string } | undefined)?.error
      if (why === 'interrupted' || why === 'canceled') { finish(); return }
      if (voice) {
        // Retry once with just the language tag; the failed utterance's later events are ignored.
        utterance = null
        clearTimers()
        start(false)
        return
      }
      finish()
    }
    synth.speak(s)
    // Light the first word straight away and give onstart a moment; if it never comes, the timer still walks the words.
    light(0)
    armFallback(NO_START_GRACE_MS + BOUNDARY_WAIT_MS)
  }
  if (synth.getVoices().length > 0) start(true)
  else void voicesReady().then(() => start(true))

  return {
    cancel: () => {
      if (cancelled) return
      cancelled = true
      clearTimers()
      utterance = null
      try { synth.cancel() } catch { /* ignore */ }
    },
  }
}
