import { getActiveLanguage, getLanguages } from './langPrefs'
import type { LangCode } from './languages'
import { stringsFor, type Strings } from './strings'
import { translate } from './translations'
import { sayQueue, type Utterance } from './voice'

/**
 * 'both' = every language that's on, primary first (new words, new phrases, greetings).
 * 'active' = only the language the child is using now (repeats, "say it again").
 */
export type SayMode = 'both' | 'active'
export const languagesFor = (mode: SayMode): LangCode[] => (mode === 'active' ? [getActiveLanguage()] : getLanguages())

/** Utterances for an app line in each language (e.g. s => s.hi(name)). */
export function lineUtterances(build: (s: Strings, lang: LangCode) => string | null, langs: LangCode[]): Utterance[] {
  return langs.flatMap((lang) => { const text = build(stringsFor(lang), lang); return text ? [{ text, lang }] : [] })
}

/**
 * Utterances for a phrase. `typedIn` = the language the text was written in: text typed in Spanish
 * is said in Spanish only (we don't machine-translate). English text is said in English plus each
 * other language it has a saved translation for; with no translation that slot is skipped.
 */
export function phraseUtterances(text: string, langs: LangCode[], typedIn: LangCode = 'en'): Utterance[] {
  if (typedIn !== 'en') return [{ text, lang: typedIn }]
  return langs.flatMap((lang) => { const t = translate(text, lang); return t ? [{ text: t, lang }] : [] })
}

export const sayLine = (build: (s: Strings, lang: LangCode) => string | null, mode: SayMode = 'both') => sayQueue(lineUtterances(build, languagesFor(mode)))
export const sayPhrase = (text: string, mode: SayMode = 'both', typedIn: LangCode = 'en') => sayQueue(phraseUtterances(text, languagesFor(mode), typedIn))
