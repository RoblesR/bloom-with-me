import { praiseFor } from '../trace/praise'
import { fingerspellLetters } from '../sign/gloss'

/**
 * WordLoop: the one spelling-and-signing sequence used for every word in the app
 * (Trace & sign, Homework words, flashcards, featured-signer flashcards, classroom turns).
 *
 *   1. trace        the child traces each letter, one at a time (no fingerspelling yet)
 *   2. fingerspell  the sign panel fingerspells every letter in order, current letter highlighted
 *   3. praise       "You just spelled apple, great job!"
 *   4. sign         the full-word sign (verified clip, or the "sign clip needed" state)
 *   5. say          the word is spoken ("Apple")
 *   then done
 *
 * Each step awaits the previous one (clip ended / speech ended), with a timeout fallback, and a
 * parent-set pause between steps. Slow mode stretches pauses, letter cards and timeouts.
 * Nothing overlaps: a new run (replay) cancels the old one first.
 */
export type Phase = 'trace' | 'fingerspell' | 'praise' | 'sign' | 'say' | 'done'

export interface LoopState {
  word: string
  letters: string[]
  phase: Phase
  /** Current letter index in trace and fingerspell phases (letters.length when finished). */
  index: number
  /** How many letters have been traced. */
  traced: number
  /** Times the sequence has run (0 until tracing completes). */
  runs: number
}

export interface StepContext {
  /** Aborted when the step times out or the loop is cancelled; media should stop. */
  signal: AbortSignal
  /** Playback speed: 1 normal, 0.75 slow, 0.5 slower. */
  speed: number
}

export interface WordLoopDeps {
  /** Show letter `index` of the word on the sign panel; resolve when its clip/card has finished. */
  fingerspellLetter(letter: string, index: number, ctx: StepContext): Promise<void>
  /** Play the full-word sign (or show "sign clip needed"); resolve when finished. */
  playWordSign(word: string, ctx: StepContext): Promise<void>
  /** Speak; resolve when speech ends. */
  speak(text: string, ctx: StepContext): Promise<void>
  /** Timer (injectable for tests). */
  sleep?(ms: number, signal: AbortSignal): Promise<void>
}

export interface WordLoopOptions {
  /** Parent setting: pause between steps, at normal speed. */
  pauseMs?: number
  /** Slow mode: 1, 0.75 or 0.5. Pauses and timeouts are divided by this. */
  speed?: number
  /** Timeout fallback per step at normal speed, if a clip/speech never reports it ended. */
  letterTimeoutMs?: number
  signTimeoutMs?: number
  speechTimeoutMs?: (text: string) => number
  onChange?: (s: LoopState) => void
  /** Fired once per full run of steps 2-5. */
  onComplete?: (word: string, run: number) => void
}

export const DEFAULT_PAUSE_MS = 600
const defaultSleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted || ms <= 0) return resolve()
  const t = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
})

export class Cancelled extends Error { constructor() { super('cancelled') } }

/** Display form of a word for speech: "APPLE" -> "Apple", "THANK YOU" -> "Thank you". */
export const sayable = (w: string) => { const l = w.trim().toLowerCase(); return l.charAt(0).toUpperCase() + l.slice(1) }

export class WordLoop {
  private s: LoopState
  private readonly deps: WordLoopDeps
  private readonly o: Required<Omit<WordLoopOptions, 'onChange' | 'onComplete'>> & Pick<WordLoopOptions, 'onChange' | 'onComplete'>
  private run: AbortController | null = null

  constructor(word: string, deps: WordLoopDeps, opts: WordLoopOptions = {}) {
    const letters = fingerspellLetters(word)
    this.s = { word: word.trim().toUpperCase(), letters, phase: letters.length ? 'trace' : 'done', index: 0, traced: 0, runs: 0 }
    this.deps = deps
    this.o = {
      pauseMs: opts.pauseMs ?? DEFAULT_PAUSE_MS,
      speed: opts.speed ?? 1,
      letterTimeoutMs: opts.letterTimeoutMs ?? 6000,
      signTimeoutMs: opts.signTimeoutMs ?? 10000,
      speechTimeoutMs: opts.speechTimeoutMs ?? ((t) => 2500 + t.length * 110),
      onChange: opts.onChange,
      onComplete: opts.onComplete,
    }
  }

  get state(): LoopState { return this.s }
  get running(): boolean { return this.run !== null }

  private set(patch: Partial<LoopState>) { this.s = { ...this.s, ...patch }; this.o.onChange?.(this.s) }

  /** The child finished tracing the current letter. Ignored outside the trace phase. */
  letterTraced(): Promise<void> | void {
    if (this.s.phase !== 'trace') return
    const traced = this.s.traced + 1
    if (traced < this.s.letters.length) { this.set({ traced, index: traced }); return }
    this.set({ traced, index: traced })
    return this.play()
  }

  /** Replay steps 2-5 (fingerspell, praise, sign, say). Only after tracing is complete. */
  replay(): Promise<void> | void {
    if (this.s.traced < this.s.letters.length) return
    return this.play()
  }

  /** Start over from tracing. */
  restart() { this.cancel(); this.set({ phase: this.s.letters.length ? 'trace' : 'done', index: 0, traced: 0 }) }

  cancel() { this.run?.abort(); this.run = null }

  private async play() {
    this.cancel()
    const run = new AbortController()
    this.run = run
    const speed = this.o.speed > 0 ? this.o.speed : 1
    const sleep = this.deps.sleep ?? defaultSleep
    const live = () => { if (run.signal.aborted) throw new Cancelled() }
    /** One step: resolves when the step ends, or after the timeout (then the step is told to stop). */
    const step = async (timeoutMs: number, fn: (ctx: StepContext) => Promise<void>) => {
      live()
      const stepCtl = new AbortController()
      const stop = () => stepCtl.abort()
      run.signal.addEventListener('abort', stop, { once: true })
      const timer = new AbortController()
      try {
        await Promise.race([
          fn({ signal: stepCtl.signal, speed }).catch(() => {}),
          sleep(timeoutMs / speed, timer.signal).then(() => { if (!timer.signal.aborted) stop() }),
        ])
      } finally {
        timer.abort(); stop(); run.signal.removeEventListener('abort', stop)
      }
      live()
    }
    const pause = async () => { live(); await sleep(this.o.pauseMs / speed, run.signal); live() }
    try {
      const { letters, word } = this.s
      for (let i = 0; i < letters.length; i++) {
        this.set({ phase: 'fingerspell', index: i })
        await step(this.o.letterTimeoutMs, (ctx) => this.deps.fingerspellLetter(letters[i], i, ctx))
        if (i < letters.length - 1) { live(); await sleep(Math.min(this.o.pauseMs, 250) / speed, run.signal) } // short beat between letters
      }
      await pause()
      const praise = praiseFor(word)
      this.set({ phase: 'praise', index: letters.length })
      await step(this.o.speechTimeoutMs(praise), (ctx) => this.deps.speak(praise, ctx))
      await pause()
      this.set({ phase: 'sign' })
      await step(this.o.signTimeoutMs, (ctx) => this.deps.playWordSign(word, ctx))
      await pause()
      const said = sayable(word)
      this.set({ phase: 'say' })
      await step(this.o.speechTimeoutMs(said), (ctx) => this.deps.speak(said, ctx))
      const runs = this.s.runs + 1
      this.set({ phase: 'done', runs })
      if (this.run === run) this.run = null
      this.o.onComplete?.(word, runs)
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e
    }
  }
}
