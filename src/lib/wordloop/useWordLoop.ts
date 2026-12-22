import { useCallback, useEffect, useRef, useState } from 'react'
import { letterHold, WordLoop, sayable, type LoopState, type LoopTexts, type WordLoopDeps } from './wordLoop'
import { defaultSignSource, isPlayable, planFingerspell, planSigns, type SignSource } from '../sign/signSource'
import type { SignClip } from '../sign/types'
import { LETTER_CARD_MS, loadSpeed } from '../sign/steps'
import { loadSettings } from '../settings'
import { getActiveLanguage, getLanguages, setActiveLanguage } from '../i18n/langPrefs'
import { DEFAULT_SIGN_LANGUAGE, isLangCode, signLanguageOf, type LangCode, type SignLanguageCode } from '../i18n/languages'
import { stringsFor } from '../i18n/strings'
import { isAbcPair } from '../lessons/abc'
import { GENERIC_PRAISE, loadPraiseLines } from '../i18n/praiseLines'
import { translate } from '../i18n/translations'
import { KID_RATE, kidPitchFor, speakOne } from '../i18n/voice'
import { DEFAULT_AVATAR_ID, effectiveAvatarId } from '../sign/avatarChoice'

/** What the sign panel shows right now. `signLanguage` labels every sign view (ASL, LSM, CSL). */
export type PanelView =
  | { kind: 'idle' }
  | { kind: 'letter'; index: number; letter: string; clip: SignClip | null; signLanguage: SignLanguageCode }
  | { kind: 'word'; clip: SignClip; part: number; parts: number; signLanguage: SignLanguageCode }
  /** `avatarId`: the student's chosen avatar, shown as the still picture ("Sign coming soon"). */
  | { kind: 'word-missing'; word: string; signLanguage: SignLanguageCode; avatarId?: string }
  | { kind: 'speech'; text: string; lang: string }
  /** Between letters while tracing: back to the avatar stand-in ("Sign coming soon"). */
  | { kind: 'between' }

export const WORD_MISSING_HOLD_MS = 1800
/** After a real signer clip finishes, hold so the child can take it in before anything advances. */
export const SIGN_HOLD_MS = 2000

/** A card that is just one letter (A-Z), e.g. a typed own word "Y". */
const isSingleLetter = (w: string) => /^[A-Za-z]$/.test(w.trim())

/** Spoken text for every language (strings.ts + translations.ts). */
export const I18N_TEXTS: LoopTexts = {
  letter: (l, lang) => (isLangCode(lang) ? stringsFor(lang).letter(l) : l),
  // The praise names the word in that language ("manzana", not "apple"). No translation: a generic line without the English word.
  praise: (w, lang) => {
    if (!isLangCode(lang)) return null
    if (lang === 'en') return stringsFor('en').praise(w)
    // A single letter (e.g. the card "Y") is praised by its letter name in that language ("i griega" in Spanish).
    if (isSingleLetter(w) || isAbcPair(w.trim())) return stringsFor(lang).praise(stringsFor(lang).letter(w))
    const t = translate(w.toLowerCase(), lang)
    return t ? stringsFor(lang).praise(sayable(t)) : GENERIC_PRAISE[lang]
  },
  // The final word uses the translation; a word with no translation is skipped in that language.
  say: (w, lang) => {
    if (!isLangCode(lang)) return null
    if (lang !== 'en' && (isSingleLetter(w) || isAbcPair(w.trim()))) return stringsFor(lang).letter(w)
    const t = translate(w.toLowerCase(), lang); return t ? sayable(t) : null
  },
}

export interface UseWordLoopOptions {
  /** A specific verified clip for the whole word (featured-signer flashcards). null = force "sign clip needed". */
  wordClip?: SignClip | null
  source?: SignSource
  /** The student whose chosen avatar performs avatar signs (and stands in on "Sign coming soon"). Without one, avatars rotate by word. */
  childId?: string | null
  onComplete?: (word: string, run: number) => void
  /** Daily-set flow: celebration (praise) first, then the signer fingerspells and signs the word. */
  praiseFirst?: boolean
  /** Each letter as the child finishes tracing it. */
  onLetterTraced?: (letter: string, index: number) => void
  /** Override settings (tests). */
  pauseMs?: number
  speed?: number
  speak?: (text: string, rate: number, onEnd: () => void, lang: string) => void
  /** Override the languages that are on (tests). Default: the picker's choice. */
  languages?: () => string[]
  activeLanguage?: () => string
  announceLetters?: boolean
  /** Hold a finished letter on screen this long before the next letter (default 3000; tests pass 0). The last letter goes straight on. */
  letterHoldMs?: number
  /** Hold after the word's sign clip ends (tests pass 0). Default 2000. */
  signHoldMs?: number
}

interface LangPlan { letterClips: (SignClip | null)[]; wordClips: SignClip[] | null }

/** Runs the shared WordLoop with real media: letter clips/cards, the word clip, speech, per language. */
export function useWordLoop(word: string, opts: UseWordLoopOptions = {}) {
  const [state, setState] = useState<LoopState | null>(null)
  const [view, setView] = useState<PanelView>({ kind: 'idle' })
  const [speed] = useState(() => opts.speed ?? loadSpeed())
  const loop = useRef<WordLoop | null>(null)
  const ended = useRef<(() => void) | null>(null)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  useEffect(() => {
    let alive = true
    const source = optsRef.current.source ?? defaultSignSource()
    const settings = loadSettings()
    const plans = new Map<SignLanguageCode, Promise<LangPlan>>()
    // The student's chosen avatar (cartoon boy if none saved). Looked up once, before any clip is picked.
    const avatarP: Promise<string | undefined> = effectiveAvatarId(optsRef.current.childId).catch(() => undefined)
    const signLang = (lang: string): SignLanguageCode => (isLangCode(lang) ? signLanguageOf(lang) : DEFAULT_SIGN_LANGUAGE)

    /** Clips for this word in one sign language. Missing clips stay null: never borrowed from another language. */
    const planFor = (sl: SignLanguageCode) => {
      let p = plans.get(sl)
      if (!p) {
        p = (async () => {
          const avatarId = await avatarP
          const fs = await planFingerspell(word, source, sl, { avatarId })
          const letterClips = fs.items.flatMap((it) => (it.type === 'clip' ? [it.clip] : it.type === 'fingerspell' ? it.letters.map((l) => l.clip) : []))
          let wordClips: SignClip[] | null
          const given = optsRef.current.wordClip
          if (given !== undefined) {
            // A featured-signer clip is in one sign language; other languages use their own library.
            const fits = given && (given.signLanguage ?? DEFAULT_SIGN_LANGUAGE) === sl
            if (fits || sl === DEFAULT_SIGN_LANGUAGE) wordClips = fits && isPlayable(given) ? [given] : null
            else wordClips = await wordFromLibrary(sl, avatarId)
          } else wordClips = await wordFromLibrary(sl, avatarId)
          return { letterClips, wordClips }
        })()
        plans.set(sl, p)
      }
      return p
    }
    const wordFromLibrary = async (sl: SignLanguageCode, avatarId?: string) => {
      // An alphabet pair ("Aa") has no word sign: its sign is the letter's own ASL fingerspelled sign.
      const sp = await planSigns(isAbcPair(word.trim()) ? word.trim()[0] : word.toLowerCase(), source, sl, { avatarId })
      return sp.items.length && sp.items.every((i) => i.type === 'clip') ? sp.items.map((i) => (i as { clip: SignClip }).clip) : null
    }

    ;(async () => {
      // Defaults are used until this resolves; don't block the first paint (or tests with fake timers).
      void loadPraiseLines()
      await planFor(DEFAULT_SIGN_LANGUAGE)
      if (!alive) return

      /** Wait for the panel to report the media ended (or the step to be stopped). */
      const untilEnded = (signal: AbortSignal) => new Promise<void>((resolve) => {
        const done = () => { if (ended.current === done) ended.current = null; resolve() }
        ended.current = done
        signal.addEventListener('abort', done, { once: true })
      })
      const hold = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
        const t = setTimeout(resolve, ms)
        signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
      })

      const deps: WordLoopDeps = {
        fingerspellLetter: async (letter, index, ctx, lang) => {
          const sl = signLang(lang)
          const clip = (await planFor(sl)).letterClips[index] ?? null
          if (ctx.signal.aborted) return
          setView({ kind: 'letter', index, letter, clip, signLanguage: sl })
          if (clip && clip.kind !== 'diagram') { await untilEnded(ctx.signal) }
          else await hold(LETTER_CARD_MS / ctx.speed, ctx.signal)
          // Signed while tracing (right after this letter's trace): show the avatar stand-in again until the next letter is traced.
          if (!ctx.signal.aborted && loop.current?.state.phase === 'trace') setView({ kind: 'between' })
        },
        playWordSign: async (w, ctx, lang) => {
          const sl = signLang(lang)
          const { wordClips } = await planFor(sl)
          if (ctx.signal.aborted) return
          if (!wordClips) { setView({ kind: 'word-missing', word: w, signLanguage: sl, avatarId: await avatarP }); await hold(WORD_MISSING_HOLD_MS / ctx.speed, ctx.signal); return }
          for (let p = 0; p < wordClips.length && !ctx.signal.aborted; p++) {
            const clip = wordClips[p]
            setView({ kind: 'word', clip, part: p, parts: wordClips.length, signLanguage: sl })
            await untilEnded(ctx.signal)
          }
          if (!ctx.signal.aborted) await hold((optsRef.current.signHoldMs ?? SIGN_HOLD_MS) / ctx.speed, ctx.signal)
        },
        speak: (text, ctx, lang) => new Promise<void>((resolve) => {
          setView({ kind: 'speech', text, lang })
          const rate = Math.max(0.5, KID_RATE * ctx.speed)
          const custom = optsRef.current.speak
          if (custom) {
            ctx.signal.addEventListener('abort', () => resolve(), { once: true })
            custom(text, rate, resolve, lang)
          } else avatarP.then((id) => speakOne({ text, lang: isLangCode(lang) ? lang : 'en' }, { rate, pitch: kidPitchFor(id ?? DEFAULT_AVATAR_ID), signal: ctx.signal })).then(resolve)
        }),
      }
      const l = new WordLoop(word, deps, {
        pauseMs: optsRef.current.pauseMs ?? settings.stepPauseMs,
        speed,
        languages: () => (optsRef.current.languages ?? getLanguages)(),
        activeLanguage: () => (optsRef.current.activeLanguage ?? getActiveLanguage)(),
        texts: I18N_TEXTS,
        signTimeoutMs: 120000, // only a safety net: never cut a signer clip off mid-sign
        praiseFirst: optsRef.current.praiseFirst,
        announceLetters: optsRef.current.announceLetters ?? settings.announceLetters,
        letterHoldMs: optsRef.current.letterHoldMs ?? letterHold.ms,
        signEachLetter: true,
        onChange: (s) => { if (alive) setState(s) },
        onComplete: (w, run) => optsRef.current.onComplete?.(w, run),
      })
      loop.current = l
      setState(l.state)
      setView({ kind: 'idle' })
    })()
    return () => { alive = false; loop.current?.cancel(); loop.current = null; ended.current = null }
  }, [word, speed])

  return {
    state,
    view,
    speed,
    letterTraced: useCallback(() => {
      const l = loop.current
      if (!l || l.state.phase !== 'trace' || l.state.announcing) return
      const i = l.state.index
      optsRef.current.onLetterTraced?.(l.state.letters[i], i)
      l.letterTraced()
    }, []),
    /** Replay in the active language (both languages come back at the next word / trace again). */
    replay: useCallback(() => { loop.current?.replay() }, []),
    /** The child tapped "again in <language>": that becomes the active language, and it replays in it. */
    replayIn: useCallback((lang: LangCode) => { setActiveLanguage(lang); loop.current?.replay(lang) }, []),
    restart: useCallback(() => { loop.current?.restart(); setView({ kind: 'idle' }) }, []),
    /** The sign panel calls this when a clip ends (or fails to play). */
    mediaEnded: useCallback(() => { ended.current?.() }, []),
  }
}
