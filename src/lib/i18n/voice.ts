import { useEffect, useState } from 'react'
import { LANGUAGES, type LangCode } from './languages'

/**
 * Speech in any supported language, one utterance at a time.
 * - pickVoiceFor() finds a device voice for the language (es-US, es-MX, es-ES / zh-CN, zh-TW ...).
 * - speakOne() resolves when the utterance ends, errors, times out, or its signal aborts.
 * - sayQueue() plays utterances strictly in order (await each onend) and interrupts any queue
 *   already playing, so two languages never overlap and a new tap still cuts off the old line.
 */
export const KID_RATE = 0.8
/** A child's voice sits higher: the avatar's speech raises the pitch (girls a little higher than boys). Browsers cap pitch at 2. */
export const KID_PITCH_BOY = 1.5
export const KID_PITCH_GIRL = 1.65
export const kidPitchFor = (avatarId?: string) => (avatarId && /girl/.test(avatarId) ? KID_PITCH_GIRL : KID_PITCH_BOY)
export interface Utterance { text: string; lang: LangCode }

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

const norm = (tag: string | undefined) => (tag ?? '').replace(/_/g, '-').toLowerCase()

export function pickVoiceFor(lang: LangCode, voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const prefs = LANGUAGES[lang].voiceLangs.map(norm)
  for (const p of prefs) {
    const exact = voices.filter((v) => norm(v.lang) === p)
    if (exact.length) {
      // English: a child-style or young voice first (pitch works best on local voices), then the usual friendly voice.
      if (lang === 'en') return exact.find((v) => /child|kid|junior|young/i.test(v.name)) ?? exact.find((v) => /female|samantha|google us/i.test(v.name)) ?? exact[0]
      return exact.find((v) => v.localService) ?? exact[0]
    }
  }
  const base = prefs[prefs.length - 1].split('-')[0]
  return voices.find((v) => norm(v.lang).split('-')[0] === base)
}

export function deviceVoices(): SpeechSynthesisVoice[] {
  return speechAvailable() ? window.speechSynthesis.getVoices() : []
}
export const hasVoiceFor = (lang: LangCode, voices: readonly SpeechSynthesisVoice[] = deviceVoices()) => !!pickVoiceFor(lang, voices)

/** Re-renders when the device's voice list loads (Chrome loads voices asynchronously). */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(deviceVoices)
  useEffect(() => {
    if (!speechAvailable()) return
    const synth = window.speechSynthesis
    const update = () => setVoices(synth.getVoices())
    update()
    synth.addEventListener?.('voiceschanged', update)
    return () => synth.removeEventListener?.('voiceschanged', update)
  }, [])
  return voices
}

const isCjk = (s: string) => /[\u3400-\u9fff]/.test(s)
/** Fallback if a browser never fires onend (happens on some Chrome/Android builds). */
export const speechTimeoutMs = (text: string, rate = KID_RATE) => (2500 + text.length * (isCjk(text) ? 320 : 110)) / Math.max(rate, 0.3)

/** Utterances being spoken. Chrome can garbage-collect an utterance mid-speech and never fire onend, so we hold on to them. */
const inFlight = new Set<SpeechSynthesisUtterance>()

/** How long speakOne waits for a slow device (Android Chrome) to report its voice list before speaking anyway. */
export const VOICES_WAIT_MS = 1500

/** Resolves once the device has voices (voiceschanged), or after timeoutMs. Immediate when the list is already there. */
let waitedForVoices = false
export function voicesReady(timeoutMs = VOICES_WAIT_MS): Promise<void> {
  // Only the first utterance on a device with no voices at all waits; later ones don't pay the delay again.
  if (!speechAvailable() || deviceVoices().length > 0 || waitedForVoices) return Promise.resolve()
  waitedForVoices = true
  return new Promise<void>((resolve) => {
    const synth = window.speechSynthesis
    let t: ReturnType<typeof setTimeout> | undefined
    const done = () => { if (t !== undefined) clearTimeout(t); synth.removeEventListener?.('voiceschanged', onChange); resolve() }
    const onChange = () => { if (synth.getVoices().length > 0) done() }
    synth.addEventListener?.('voiceschanged', onChange)
    t = setTimeout(done, timeoutMs)
  })
}

export function speakOne(u: Utterance, opts: { rate?: number; pitch?: number; signal?: AbortSignal } = {}): Promise<void> {
  return new Promise<void>((resolve) => {
    if (!speechAvailable() || !u.text.trim() || opts.signal?.aborted) return resolve()
    const synth = window.speechSynthesis
    let done = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const onAbort = () => { synth.cancel(); finish() }
    function finish() { if (done) return; done = true; if (timer !== undefined) clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort); resolve() }
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    const start = (withVoice: boolean) => {
      if (done) return
      const s = new SpeechSynthesisUtterance(u.text)
      s.rate = opts.rate ?? KID_RATE
      s.pitch = opts.pitch ?? 1.05
      s.volume = 1
      const voice = withVoice ? pickVoiceFor(u.lang, synth.getVoices()) : undefined
      // With no matching voice we still tag the language; Android Chrome then picks an engine voice for that language.
      s.lang = voice?.lang ?? LANGUAGES[u.lang].voiceLangs[0]
      if (voice) s.voice = voice
      inFlight.add(s)
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => { inFlight.delete(s); finish() }, speechTimeoutMs(u.text, s.rate))
      s.onend = () => { inFlight.delete(s); finish() }
      s.onerror = (e) => {
        inFlight.delete(s)
        const why = (e as { error?: string } | undefined)?.error
        // The chosen voice failed (e.g. a network voice while offline): say it once more with just the language tag, so it is not silently skipped.
        if (voice && why && why !== 'interrupted' && why !== 'canceled' && !done) { start(false); return }
        finish()
      }
      synth.speak(s)
    }
    // Android Chrome fills its voice list late: wait for it (briefly) so Spanish gets a Spanish voice instead of the default one.
    if (deviceVoices().length > 0) start(true)
    else void voicesReady().then(() => start(true))
  })
}

/** Say each utterance in order, each one starting only when the one before has ended (never queued together, which Android Chrome can cut off). Does not interrupt other speech. */
export async function speakChain(list: Utterance[], opts: { rate?: number; pitch?: number; signal?: AbortSignal } = {}): Promise<void> {
  for (const u of list) {
    if (opts.signal?.aborted) break
    await speakOne(u, opts)
  }
}

let current: AbortController | null = null

/** Interrupt whatever is being said. */
export function stopSpeaking() {
  current?.abort(); current = null
  if (speechAvailable()) window.speechSynthesis.cancel()
}

/** Say each utterance in order, waiting for each to end. Cancels any queue already playing. */
export async function sayQueue(list: Utterance[], opts: { rate?: number; signal?: AbortSignal } = {}): Promise<void> {
  stopSpeaking()
  const ctl = new AbortController()
  current = ctl
  opts.signal?.addEventListener('abort', () => ctl.abort(), { once: true })
  for (const u of list) {
    if (ctl.signal.aborted) break
    await speakOne(u, { rate: opts.rate, signal: ctl.signal })
  }
  if (current === ctl) current = null
}
