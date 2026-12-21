import { LANGUAGES } from '../i18n/languages'
import { KID_RATE, pickVoiceFor, speechAvailable, stopSpeaking, voicesReady } from '../i18n/voice'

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

/** Index (counting only word tokens) of the word being spoken at character offset `charIndex`. */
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

/** How long the mobile fallback waits for a real word-boundary event before stepping through the words itself. */
export const BOUNDARY_WAIT_MS = 350
/** Rough per-character speaking time at rate 1 (ms), plus a small fixed time per word. */
const MS_PER_CHAR = 75
const MS_PER_WORD = 90
/** Extra wait before arming the fallback when the browser never fires onstart. */
const NO_START_GRACE_MS = 250

export interface ReadAloudHandle { cancel: () => void }

/**
 * Read a flashcard definition aloud in English at the kid-friendly rate, reporting the word being spoken
 * (index among the word tokens) through onWord, so each word can light up like a finger under it.
 * Uses the same device voices as the rest of the app. Some phones never fire word-boundary events: if none
 * arrives within BOUNDARY_WAIT_MS of speech starting, a gentle timer steps through the words, each one's time
 * proportional to its length and the kid rate. If a boundary event does arrive, the timer is dropped.
 * onWord(null) is sent when speech ends or fails (not on cancel, so callers can clear their own state).
 */
export function readDefinitionAloud(def: string, onWord: (i: number | null) => void): ReadAloudHandle {
  const tokens = tokenizeDefinition(def)
  const words = tokens.filter((t) => t.word)
  let cancelled = false
  let fallbackStart: ReturnType<typeof setTimeout> | undefined
  let step: ReturnType<typeof setTimeout> | undefined
  let gotBoundary = false
  const clearTimers = () => {
    if (fallbackStart !== undefined) clearTimeout(fallbackStart)
    if (step !== undefined) clearTimeout(step)
    fallbackStart = step = undefined
  }
  const finish = () => { if (cancelled) return; cancelled = true; clearTimers(); onWord(null) }
  const runFallback = () => {
    if (cancelled || gotBoundary || !words.length) return
    let i = 0
    const next = () => {
      if (cancelled || gotBoundary || i >= words.length) return
      onWord(i)
      const dur = (MS_PER_WORD + words[i].text.length * MS_PER_CHAR) / KID_RATE
      i++
      step = setTimeout(next, dur)
    }
    next()
  }
  const armFallback = (delay: number) => {
    if (cancelled || gotBoundary) return
    if (fallbackStart !== undefined) clearTimeout(fallbackStart)
    fallbackStart = setTimeout(runFallback, delay)
  }

  if (!speechAvailable() || !def.trim() || typeof SpeechSynthesisUtterance === 'undefined') {
    return { cancel: () => { cancelled = true; clearTimers() } }
  }
  stopSpeaking()
  const synth = window.speechSynthesis
  const start = (withVoice: boolean) => {
    if (cancelled) return
    const s = new SpeechSynthesisUtterance(def)
    s.rate = KID_RATE
    s.pitch = 1.05
    const voice = withVoice ? pickVoiceFor('en', synth.getVoices()) : undefined
    s.lang = voice?.lang ?? LANGUAGES.en.voiceLangs[0]
    if (voice) s.voice = voice
    s.onstart = () => armFallback(BOUNDARY_WAIT_MS)
    s.onboundary = (e: SpeechSynthesisEvent) => {
      if (cancelled) return
      if (e.name && e.name !== 'word') return
      const idx = wordIndexAtChar(tokens, e.charIndex)
      if (idx === null) return
      gotBoundary = true
      clearTimers()
      onWord(idx)
    }
    s.onend = () => finish()
    s.onerror = (e) => {
      const why = (e as { error?: string } | undefined)?.error
      if (why === 'interrupted' || why === 'canceled') { finish(); return }
      if (voice && !cancelled) { clearTimers(); start(false); return }
      finish()
    }
    synth.speak(s)
    armFallback(BOUNDARY_WAIT_MS + NO_START_GRACE_MS)
  }
  if (synth.getVoices().length > 0) start(true)
  else void voicesReady().then(() => start(true))

  return {
    cancel: () => {
      if (cancelled) return
      cancelled = true
      clearTimers()
      try { synth.cancel() } catch { /* ignore */ }
    },
  }
}
