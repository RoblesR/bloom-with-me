import { praiseFor } from '../trace/praise'
import { fingerspellLetters } from '../sign/gloss'
import { isAbcPair } from '../lessons/abc'
import { SIGN_LANGUAGE_FOLLOWS_SPOKEN, spokenLangsForSignSteps } from '../i18n/languages'
import { FINGERSPELL_GAP_MS } from '../sign/steps'

/**
 * WordLoop: the one spelling-and-signing sequence used for every word in the app
 * (Trace & sign, Homework words, flashcards, featured-signer flashcards, classroom turns).
 *
 * One language (e.g. English):
 *   1. trace        the child traces each letter; each finished letter is said ("A")
 *   2. fingerspell  the sign panel fingerspells every letter (ASL), current letter highlighted
 *   3. praise       "You just spelled apple, great job!"
 *   4. sign         the full-word sign (verified clip, or the "sign clip needed" state)
 *   5. say          the word is spoken ("Apple")
 *
 * Two languages (L1 primary, L2 second; e.g. English + Spanish): spoken steps run for L1 and then
 * for L2. Sign steps follow SIGN_LANGUAGE_FOLLOWS_SPOKEN (currently off, so ASL only):
 *   1. trace        each letter said in L1 then L2 ("B", "be")
 *   2. fingerspell  all letters in ASL once (not ASL then LSM/CSL, while the flag is off)
 *   3. praise       L1 praise, then L2 praise (both before any word sign)
 *   4. sign         the ASL word sign once (not ASL then LSM/CSL, while the flag is off)
 *   5. say          "Apple", then "Manzana" (skipped if the word has no translation)
 * When SIGN_LANGUAGE_FOLLOWS_SPOKEN is on, fingerspell and word-sign run in each spoken
 * language's own sign language (English = ASL, Spanish = LSM, Chinese = CSL).
 * After that, replays run in the ACTIVE language only (the one the child is using), until the
 * next word or the next "trace again", which present both languages again.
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
  /** Language of the current step (spoken language code, e.g. 'en', 'es'). */
  lang: string
  /** Languages of the current/last run, in order. */
  langs: string[]
  /** A traced letter is being announced; tracing input waits. */
  announcing: boolean
}

export interface StepContext {
  /** Aborted when the step times out or the loop is cancelled; media should stop. */
  signal: AbortSignal
  /** Playback speed: 1 normal, 0.75 slow, 0.5 slower. */
  speed: number
}

export interface WordLoopDeps {
  /** Show letter `index` in `lang`'s sign language; resolve when its clip/card has finished. */
  fingerspellLetter(letter: string, index: number, ctx: StepContext, lang: string): Promise<void>
  /** Play the full-word sign in `lang`'s sign language (or show "sign clip needed"); resolve when finished. */
  playWordSign(word: string, ctx: StepContext, lang: string): Promise<void>
  /** Speak in `lang`; resolve when speech ends. */
  speak(text: string, ctx: StepContext, lang: string): Promise<void>
  /** Timer (injectable for tests). */
  sleep?(ms: number, signal: AbortSignal): Promise<void>
}

/** What is said, per language. null = skip that utterance. */
export interface LoopTexts {
  letter(letter: string, lang: string): string | null
  praise(word: string, lang: string): string | null
  say(word: string, lang: string): string | null
}

export interface WordLoopOptions {
  /** Parent setting: pause between steps, at normal speed. */
  pauseMs?: number
  /** Slow mode: 1, 0.75 or 0.5. Pauses and timeouts are divided by this. */
  speed?: number
  /** Timeout fallback per step at normal speed, if a clip/speech never reports it ended. */
  letterTimeoutMs?: number
  /** Daily-set flow: the celebration (praise, L1 then L2) comes first, then the signer fingerspells and signs the word. */
  praiseFirst?: boolean
  signTimeoutMs?: number
  speechTimeoutMs?: (text: string) => number
  /** Spoken languages that are on, primary first (read at the start of each run). Default ['en']. */
  languages?: () => string[]
  /** The language the child is using now; replays use only this one. Default: the primary. */
  activeLanguage?: () => string
  texts?: LoopTexts
  /** Say each letter as the child finishes tracing it. */
  announceLetters?: boolean
  /**
   * After a letter (that is not the last) is finished it stays on screen, finished, for this long before the next letter comes up.
   * The app uses LETTER_HOLD_MS (3 seconds); default here is 0 (no hold). The last letter goes straight on to the word flow.
   */
  letterHoldMs?: number
  /**
   * Ricardo: each letter's sign plays right after that letter's trace is finished (never before), as the response to it.
   * After the word is finished, the end-of-word fingerspelling pass still runs (Ricardo, Dec 21: the avatar spells out the whole
   * word once the child is done spelling it), at the medium pace below.
   */
  signEachLetter?: boolean
  /** Override SIGN_LANGUAGE_FOLLOWS_SPOKEN (tests, or a future settings toggle). */
  signLanguageFollowsSpoken?: boolean
  onChange?: (s: LoopState) => void
  /** Fired once per full run of steps 2-5. */
  onComplete?: (word: string, run: number) => void
}

export const DEFAULT_PAUSE_MS = 600
/** How long a finished letter stays in view before the next letter is offered (Ricardo: 3 seconds). */
export const LETTER_HOLD_MS = 3000
/** The hold the app uses unless a caller passes its own. Only the test setup changes this (to 0, so older tests can trace letters back to back). */
export const letterHold = { ms: LETTER_HOLD_MS }
const defaultSleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted || ms <= 0) return resolve()
  const t = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
})

export class Cancelled extends Error { constructor() { super('cancelled') } }

/** Display form of a word for speech: "APPLE" -> "Apple", "THANK YOU" -> "Thank you". */
export const sayable = (w: string) => { const l = w.trim().toLowerCase(); return l.charAt(0).toUpperCase() + l.slice(1) }

export const ENGLISH_TEXTS: LoopTexts = {
  letter: (l) => l,
  praise: (w) => praiseFor(w),
  say: (w) => sayable(w),
}

const cjk = (t: string) => /[\u3400-\u9fff]/.test(t)

type Run = {
  ctl: AbortController
  speed: number
  live(): void
  step(timeoutMs: number, fn: (ctx: StepContext) => Promise<void>): Promise<void>
  beat(ms: number): Promise<void>
}

export class WordLoop {
  private s: LoopState
  private readonly deps: WordLoopDeps
  private readonly o: Required<Omit<WordLoopOptions, 'onChange' | 'onComplete'>> & Pick<WordLoopOptions, 'onChange' | 'onComplete'>
  private run: AbortController | null = null

  constructor(word: string, deps: WordLoopDeps, opts: WordLoopOptions = {}) {
    // An alphabet pair ("Aa") keeps its mixed case and traces the capital first, then the lowercase letter.
    const pair = isAbcPair(word.trim())
    const letters = pair ? word.trim().split('') : fingerspellLetters(word)
    const languages = opts.languages ?? (() => ['en'])
    const first = languages()[0] ?? 'en'
    this.s = { word: pair ? word.trim() : word.trim().toUpperCase(), letters, phase: letters.length ? 'trace' : 'done', index: 0, traced: 0, runs: 0, lang: first, langs: languages(), announcing: false }
    this.deps = deps
    this.o = {
      pauseMs: opts.pauseMs ?? DEFAULT_PAUSE_MS,
      speed: opts.speed ?? 1,
      letterTimeoutMs: opts.letterTimeoutMs ?? 6000,
      praiseFirst: opts.praiseFirst ?? false,
      signTimeoutMs: opts.signTimeoutMs ?? 10000,
      speechTimeoutMs: opts.speechTimeoutMs ?? ((t) => 2500 + t.length * (cjk(t) ? 320 : 110)),
      languages,
      activeLanguage: opts.activeLanguage ?? (() => languages()[0] ?? 'en'),
      texts: opts.texts ?? ENGLISH_TEXTS,
      announceLetters: opts.announceLetters ?? false,
      letterHoldMs: opts.letterHoldMs ?? 0,
      signEachLetter: opts.signEachLetter ?? false,
      signLanguageFollowsSpoken: opts.signLanguageFollowsSpoken ?? SIGN_LANGUAGE_FOLLOWS_SPOKEN,
      onChange: opts.onChange,
      onComplete: opts.onComplete,
    }
  }

  get state(): LoopState { return this.s }
  get running(): boolean { return this.run !== null }

  private set(patch: Partial<LoopState>) { this.s = { ...this.s, ...patch }; this.o.onChange?.(this.s) }

  private langsNow(): string[] { const l = this.o.languages(); return l.length ? l : ['en'] }

  /** The child finished tracing the current letter. Ignored outside the trace phase or while announcing. */
  letterTraced(): Promise<void> | void {
    if (this.s.phase !== 'trace' || this.s.announcing) return
    const letter = this.s.letters[this.s.traced]
    const advance = () => {
      const traced = this.s.traced + 1
      this.set({ traced, index: traced, announcing: false })
      // Ricardo (Dec 21): once the word is spelled, the avatar fingerspells the whole word again, first letter to last, at a medium pace.
      if (traced >= this.s.letters.length) return this.play(this.langsNow())
    }
    const last = this.s.traced + 1 >= this.s.letters.length
    const hold = last ? 0 : this.o.letterHoldMs
    const signNow = this.o.signEachLetter
    if (!signNow && !this.o.announceLetters && hold <= 0) return advance()
    // Input waits (announcing) while the letter is said, while its sign plays, and while it stays on screen finished; Skip / Trace again cancel it.
    return (async () => {
      if (this.o.announceLetters) { if (!(await this.announce(letter))) return }
      else this.set({ announcing: true })
      // The letter's own sign, right after its trace (and its spoken name) is done.
      if (signNow && !(await this.showLetterSign(letter, this.s.traced))) return
      if (hold > 0) {
        const r = this.begin()
        try { await r.beat(hold) } catch (e) { if (e instanceof Cancelled) return; throw e }
        if (this.run === r.ctl) this.run = null
      }
      advance()
    })()
  }

  /** Play the sign for one just-traced letter. Resolves false if cancelled. */
  private async showLetterSign(letter: string, index: number): Promise<boolean> {
    const r = this.begin()
    const lang = this.langsNow()[0]
    try {
      await r.step(this.o.letterTimeoutMs, (ctx) => this.deps.fingerspellLetter(letter, index, ctx, lang))
      if (this.run === r.ctl) this.run = null
      return true
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e
      return false
    }
  }

  /** Say a traced letter in each language that's on (L1 then L2). Resolves false if cancelled. */
  private async announce(letter: string): Promise<boolean> {
    const r = this.begin()
    const langs = this.langsNow()
    this.set({ announcing: true, langs })
    try {
      for (let k = 0; k < langs.length; k++) {
        const text = this.o.texts.letter(letter, langs[k])
        if (!text) continue
        this.set({ lang: langs[k] })
        await r.step(this.o.speechTimeoutMs(text), (ctx) => this.deps.speak(text, ctx, langs[k]))
      }
      if (this.run === r.ctl) this.run = null
      return true
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e
      return false
    }
  }

  /**
   * Replay steps 2-5. Only after tracing is complete. With two languages on, a replay says every language that's on,
   * in order (English, then Spanish), each starting when the one before ended. A given lang (the child tapped
   * "again in Spanish") replays just that one language.
   */
  replay(lang?: string): Promise<void> | void {
    if (this.s.traced < this.s.letters.length) return
    const on = this.langsNow()
    return this.play(lang && on.includes(lang) ? [lang] : on)
  }

  /** Start over from tracing (both languages are presented again after it). */
  restart() { this.cancel(); this.set({ phase: this.s.letters.length ? 'trace' : 'done', index: 0, traced: 0, announcing: false }) }

  cancel() { this.run?.abort(); this.run = null; if (this.s.announcing) this.set({ announcing: false }) }

  /** A fresh run (cancels any previous one) with step/pause helpers bound to it. */
  private begin(): Run {
    this.run?.abort()
    const ctl = new AbortController()
    this.run = ctl
    const speed = this.o.speed > 0 ? this.o.speed : 1
    const sleep = this.deps.sleep ?? defaultSleep
    const live = () => { if (ctl.signal.aborted) throw new Cancelled() }
    /** One step: resolves when the step ends, or after the timeout (then the step is told to stop). */
    const step = async (timeoutMs: number, fn: (ctx: StepContext) => Promise<void>) => {
      live()
      const stepCtl = new AbortController()
      const stop = () => stepCtl.abort()
      ctl.signal.addEventListener('abort', stop, { once: true })
      const timer = new AbortController()
      try {
        await Promise.race([
          fn({ signal: stepCtl.signal, speed }).catch(() => {}),
          sleep(timeoutMs / speed, timer.signal).then(() => { if (!timer.signal.aborted) stop() }),
        ])
      } finally {
        timer.abort(); stop(); ctl.signal.removeEventListener('abort', stop)
      }
      live()
    }
    const beat = async (ms: number) => { live(); await sleep(ms / speed, ctl.signal); live() }
    return { ctl, speed, live, step, beat }
  }

  private async play(langs: string[], skipFingerspell = false) {
    const r = this.begin()
    const { pauseMs } = this.o
    const short = Math.min(pauseMs, 250)
    const t = this.o.texts
    try {
      const { letters, word } = this.s
      const signLangs = spokenLangsForSignSteps(langs, this.o.signLanguageFollowsSpoken)
      const praiseStep = async () => {
        await this.speakEach(r, 'praise', langs, (lang) => t.praise(word, lang), short, letters.length)
        await r.beat(pauseMs)
      }
      const fingerStep = async () => {
        for (let k = 0; k < signLangs.length; k++) {
          if (k > 0) await r.beat(pauseMs)
          for (let i = 0; i < letters.length; i++) {
            this.set({ phase: 'fingerspell', index: i, lang: signLangs[k], langs, announcing: false })
            await r.step(this.o.letterTimeoutMs, (ctx) => this.deps.fingerspellLetter(letters[i], i, ctx, signLangs[k]))
            // Medium pace: hold the finished handshape briefly so each letter reads clearly before the next one.
            if (i < letters.length - 1) await r.beat(FINGERSPELL_GAP_MS * this.o.speed * (this.o.speed <= 0.5 ? 0.75 / 0.5 : 1))
          }
        }
        await r.beat(pauseMs)
      }
      // 2-3. normally fingerspell then praise; in the daily-set flow the celebration (praise) comes first, then the signer
      if (skipFingerspell) await praiseStep()
      else if (this.o.praiseFirst) { await praiseStep(); await fingerStep() } else { await fingerStep(); await praiseStep() }
      // 4. the word sign: ASL once (flag off), or each spoken language's sign language (flag on)
      for (let k = 0; k < signLangs.length; k++) {
        if (k > 0) await r.beat(short)
        this.set({ phase: 'sign', lang: signLangs[k], index: letters.length })
        await r.step(this.o.signTimeoutMs, (ctx) => this.deps.playWordSign(word, ctx, signLangs[k]))
      }
      await r.beat(pauseMs)
      // 5. the word, L1 then L2
      await this.speakEach(r, 'say', langs, (lang) => t.say(word, lang), short, letters.length)
      const runs = this.s.runs + 1
      this.set({ phase: 'done', runs })
      if (this.run === r.ctl) this.run = null
      this.o.onComplete?.(word, runs)
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e
    }
  }

  private async speakEach(r: Run, phase: Phase, langs: string[], text: (lang: string) => string | null, gap: number, index: number) {
    let first = true
    for (const lang of langs) {
      const said = text(lang)
      if (!said) continue
      if (!first) await r.beat(gap)
      first = false
      this.set({ phase, lang, index })
      await r.step(this.o.speechTimeoutMs(said), (ctx) => this.deps.speak(said, ctx, lang))
    }
    if (first) this.set({ phase, index }) // nothing to say in any language: still pass through the phase
  }
}
