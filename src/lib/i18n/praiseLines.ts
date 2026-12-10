import { getStore } from '../storage/store'
import { LANG_CODES, isLangCode, type LangCode } from './languages'

/** Org-wide praise lines. `public:` syncs to every device; local store is the fallback when the cloud is off. */
export const ORG_SETTINGS_KEY = 'public:org-settings'
export const PRAISE_MAX_LEN = 120
export const WORD_PLACEHOLDER = '{word}'

/** Starting values for every supported spoken language. Adding a language requires a default here. */
export const DEFAULT_PRAISE = {
  en: 'You just spelled {word}, great job!',
  es: '¡Acabas de deletrear {word}, buen trabajo!',
  zh: '你刚刚拼出了 {word}，真棒！',
} as const satisfies Record<LangCode, string>

/** Used when a word has no translation in that language, so an English word is never dropped into a Spanish/Chinese sentence. */
export const GENERIC_PRAISE: Record<LangCode, string> = {
  en: 'Great job, you spelled it!',
  es: '¡Muy bien, lo deletreaste, buen trabajo!',
  zh: '你拼出来了，真棒！',
}

export type OrgSettings = { praise?: Partial<Record<LangCode, string>> }

let cache: Record<LangCode, string> | null = null

export const defaultPraiseLines = (): Record<LangCode, string> => ({ ...DEFAULT_PRAISE })

export function praiseTemplate(lang: LangCode): string {
  return cache?.[lang] ?? DEFAULT_PRAISE[lang] ?? DEFAULT_PRAISE.en
}

/** Fill `{word}` with the spelled word (lowercase). If the placeholder is missing, still say the line and append the word. */
export function applyPraise(template: string, word: string): string {
  const w = word.toLowerCase()
  if (/\{word\}/i.test(template)) return template.replace(/\{word\}/gi, w)
  const t = template.trim()
  if (!t) return applyPraise(DEFAULT_PRAISE.en, word)
  return /[\s，,、]$/.test(t) ? `${t}${w}` : `${t} ${w}`
}

export function praiseHint(template: string): string | null {
  if (template.trim().length > PRAISE_MAX_LEN) return 'Keep this to about 120 characters.'
  if (!/\{word\}/i.test(template)) return 'Include {word} where the spelled word should be said.'
  return null
}

function sanitize(stored?: OrgSettings | null): Record<LangCode, string> {
  const out = defaultPraiseLines()
  if (!stored?.praise) return out
  for (const lang of LANG_CODES) {
    const v = stored.praise[lang]
    if (typeof v === 'string' && v.trim()) out[lang] = v
  }
  return out
}

export async function loadPraiseLines(): Promise<Record<LangCode, string>> {
  try {
    cache = sanitize(await getStore().get<OrgSettings>(ORG_SETTINGS_KEY))
  } catch {
    cache = cache ?? defaultPraiseLines()
  }
  return { ...cache }
}

export async function savePraiseLines(lines: Partial<Record<LangCode, string>>): Promise<{ ok: true; lines: Record<LangCode, string> } | { ok: false; lang: LangCode; hint: string }> {
  const next = await loadPraiseLines()
  for (const lang of LANG_CODES) {
    if (lines[lang] === undefined) continue
    const v = lines[lang]!.trim()
    const hint = praiseHint(v)
    if (hint) return { ok: false, lang, hint }
    next[lang] = v
  }
  cache = next
  await getStore().set(ORG_SETTINGS_KEY, { praise: next } satisfies OrgSettings)
  return { ok: true, lines: { ...next } }
}

export function resetPraiseCache() { cache = null }
export function isPraiseLang(v: string): v is LangCode { return isLangCode(v) }
