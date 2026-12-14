import type { LangCode } from './languages'
import { applyPraise, praiseTemplate } from './praiseLines'

/**
 * Everything the app itself says out loud, per language. Original translations, to be checked by
 * native speakers before launch (docs/LANGUAGES.md). Names are inserted as typed.
 */
export type DayPart = 'morning' | 'afternoon' | 'evening'
export type Activity = 'phrases' | 'signs' | 'tracing'

export interface Strings {
  /** How a letter is said on its own while tracing. */
  letter(upper: string): string
  /** Step 3 of WordLoop. `spelled` is the word exactly as the child traced it. */
  praise(spelled: string): string
  greeting(part: DayPart, name: string): string
  hi(name: string): string
  callUp(name: string): string
  tryAgain: string
  askTeacher: string
  great(activity: Activity, name: string): string
  niceTry(name: string): string
  sessionDone(name: string): string
  yes: string
  no: string
}

/** Spanish letter names (Latin American usage, as US Spanish-speaking schools teach them). */
const ES_LETTERS: Record<string, string> = {
  A: 'a', B: 'be', C: 'ce', D: 'de', E: 'e', F: 'efe', G: 'ge', H: 'hache', I: 'i', J: 'jota', K: 'ka', L: 'ele', M: 'eme',
  N: 'ene', O: 'o', P: 'pe', Q: 'cu', R: 'erre', S: 'ese', T: 'te', U: 'u', V: 'uve', W: 'uve doble', X: 'equis', Y: 'i griega', Z: 'zeta',
}

export const STRINGS: Record<LangCode, Strings> = {
  en: {
    letter: (l) => l.toUpperCase(),
    praise: (w) => applyPraise(praiseTemplate('en'), w),
    greeting: (part, name) => `Good ${part}, ${name.trim()}`,
    hi: (name) => `Hi ${name.trim()}!`,
    callUp: (name) => `Hey ${name.trim()}, come show what you learned!`,
    tryAgain: "Hmm, let's try again!",
    askTeacher: "Let's ask your teacher for help.",
    great: (a, name) => `Great ${a === 'phrases' ? 'talking' : a === 'signs' ? 'signing' : 'tracing'}, ${name.trim()}!`,
    niceTry: (name) => `Nice try, ${name.trim()}. We'll practice together.`,
    sessionDone: (name) => `Done! Great job, ${name.trim()}!`,
    yes: 'Yes',
    no: 'No',
  },
  es: {
    letter: (l) => ES_LETTERS[l.toUpperCase()] ?? l.toLowerCase(),
    praise: (w) => applyPraise(praiseTemplate('es'), w),
    greeting: (part, name) => `${part === 'morning' ? 'Buenos días' : part === 'afternoon' ? 'Buenas tardes' : 'Buenas noches'}, ${name.trim()}`,
    hi: (name) => `¡Hola, ${name.trim()}!`,
    callUp: (name) => `¡Oye, ${name.trim()}, ven a mostrar lo que aprendiste!`,
    tryAgain: '¡Mmm, intentemos otra vez!',
    askTeacher: 'Vamos a pedirle ayuda a tu maestro o maestra.',
    great: (a, name) => `¡Qué bien ${a === 'phrases' ? 'hablaste' : a === 'signs' ? 'señaste' : 'trazaste'}, ${name.trim()}!`,
    niceTry: (name) => `Buen intento, ${name.trim()}. Vamos a practicar juntos.`,
    sessionDone: (name) => `¡Listo! ¡Buen trabajo, ${name.trim()}!`,
    yes: 'Sí',
    no: 'No',
  },
  zh: {
    // Chinese schools teach the Latin alphabet with English letter names, so a Chinese voice
    // reads the letter itself (A = "ei", B = "bi"...). See docs/LANGUAGES.md.
    letter: (l) => l.toUpperCase(),
    praise: (w) => applyPraise(praiseTemplate('zh'), w),
    greeting: (part, name) => `${part === 'morning' ? '早上好' : part === 'afternoon' ? '下午好' : '晚上好'}，${name.trim()}`,
    hi: (name) => `你好，${name.trim()}！`,
    callUp: (name) => `${name.trim()}，快来展示你学到的东西吧！`,
    tryAgain: '嗯，我们再试一次！',
    askTeacher: '我们请老师来帮忙吧。',
    great: (a, name) => `${name.trim()}，${a === 'phrases' ? '说' : a === 'signs' ? '手语打' : '描'}得真棒！`,
    niceTry: (name) => `${name.trim()}，试得很好。我们一起练习吧。`,
    sessionDone: (name) => `完成了！${name.trim()}，真棒！`,
    yes: '是',
    no: '不是',
  },
}

export const stringsFor = (lang: LangCode): Strings => STRINGS[lang]
