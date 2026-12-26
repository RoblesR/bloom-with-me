/** Channel 1: spoken voice via the Web Speech API, at a slower kid-friendly rate. */
export const KID_RATE = 0.8

export interface SpeakOptions { rate?: number; pitch?: number; onEnd?: () => void }

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return voices.find((v) => v.lang === 'en-US' && /female|samantha|google us/i.test(v.name))
    ?? voices.find((v) => v.lang?.startsWith('en'))
}

export function speak(text: string, opts: SpeakOptions = {}): boolean {
  if (!speechAvailable()) { opts.onEnd?.(); return false }
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.rate = opts.rate ?? KID_RATE
  u.pitch = opts.pitch ?? 1.05
  u.volume = 1
  u.lang = 'en-US'
  const voice = pickVoice(synth.getVoices())
  if (voice) u.voice = voice
  if (opts.onEnd) { let fired = false; const end = () => { if (!fired) { fired = true; opts.onEnd?.() } }; u.onend = end; u.onerror = end }
  synth.speak(u)
  return true
}
