/**
 * Spoken languages Bloom can use, and the sign language that goes with each.
 *
 * To add a language (e.g. Vietnamese): add an entry here, then add its strings in strings.ts
 * (TypeScript refuses to build until every language has every string) and, optionally, its
 * vocabulary in translations.ts. See docs/LANGUAGES.md.
 */
export interface LanguageInfo {
  /** English name, for parents and docs. */
  name: string
  /** The language's own name, shown on the picker. */
  nativeName: string
  /** Short chip label in the top bar. */
  short: string
  /** BCP-47 tags to look for in the device's voices, best first. */
  voiceLangs: readonly string[]
  /** The sign language shown with this spoken language. Clip ids use it as a prefix, e.g. LSM:FS-A. */
  signLanguage: SignLanguageCode
  signLanguageName: string
}

/**
 * Sign languages. ASL is the original library; every other code is its own, separate library
 * (different alphabet and handshapes). A clip from one is never shown for another.
 */
export const SIGN_LANGUAGES = {
  ASL: 'American Sign Language',
  LSM: 'Lengua de Señas Mexicana (Mexican Sign Language)',
  CSL: '中国手语 (Chinese Sign Language)',
} as const
export type SignLanguageCode = keyof typeof SIGN_LANGUAGES
export const DEFAULT_SIGN_LANGUAGE: SignLanguageCode = 'ASL'
export const isSignLanguage = (v: unknown): v is SignLanguageCode => typeof v === 'string' && v in SIGN_LANGUAGES

/**
 * When true, fingerspell and word-sign use each spoken language's own sign language
 * (English = ASL, Spanish = LSM, Chinese = CSL). When false (the current default), every
 * sign or fingerspell step is ASL only — even with two spoken languages — so LSM/CSL
 * "not yet recorded" placeholders are not shown. LSM/CSL clip ids stay in the library.
 * Flip this to restore heritage-language signing later.
 */
export const SIGN_LANGUAGE_FOLLOWS_SPOKEN = false

export const LANGUAGES = {
  en: { name: 'English', nativeName: 'English', short: 'EN', voiceLangs: ['en-US', 'en-CA', 'en-GB', 'en-AU', 'en'], signLanguage: 'ASL', signLanguageName: SIGN_LANGUAGES.ASL },
  // LSM is the default for US Spanish-speaking families (most are of Mexican heritage). Families
  // who use another Spanish-speaking sign language can get it once that library exists.
  es: { name: 'Spanish', nativeName: 'Español', short: 'ES', voiceLangs: ['es-US', 'es-MX', 'es-419', 'es-ES', 'es'], signLanguage: 'LSM', signLanguageName: SIGN_LANGUAGES.LSM },
  zh: { name: 'Mandarin Chinese', nativeName: '中文', short: '中文', voiceLangs: ['zh-CN', 'cmn-CN', 'cmn-Hans-CN', 'zh-TW', 'cmn-TW', 'zh-HK', 'zh', 'cmn'], signLanguage: 'CSL', signLanguageName: SIGN_LANGUAGES.CSL },
} as const satisfies Record<string, LanguageInfo>

export type LangCode = keyof typeof LANGUAGES
export const LANG_CODES = Object.keys(LANGUAGES) as LangCode[]
export const isLangCode = (v: unknown): v is LangCode => typeof v === 'string' && v in LANGUAGES
export const langInfo = (code: LangCode): LanguageInfo => LANGUAGES[code]
export const heritageSignLanguageOf = (code: LangCode): SignLanguageCode => LANGUAGES[code].signLanguage

/** Sign language to show for a spoken language, honoring SIGN_LANGUAGE_FOLLOWS_SPOKEN. */
export function signLanguageOf(code: LangCode): SignLanguageCode {
  return SIGN_LANGUAGE_FOLLOWS_SPOKEN ? heritageSignLanguageOf(code) : DEFAULT_SIGN_LANGUAGE
}

/**
 * Spoken-language codes to use for fingerspell and word-sign steps.
 * With the flag off this is a single pass (ASL). With the flag on, one pass per
 * distinct heritage sign language, in spoken order.
 */
export function spokenLangsForSignSteps(spoken: readonly string[], follow = SIGN_LANGUAGE_FOLLOWS_SPOKEN): string[] {
  if (!follow) return [spoken[0] ?? 'en']
  const seen = new Set<SignLanguageCode>()
  const out: string[] = []
  for (const l of spoken) {
    const sl = isLangCode(l) ? heritageSignLanguageOf(l) : DEFAULT_SIGN_LANGUAGE
    if (seen.has(sl)) continue
    seen.add(sl)
    out.push(l)
  }
  return out.length ? out : ['en']
}
