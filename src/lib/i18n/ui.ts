import { useSyncExternalStore } from 'react'
import { ROWS } from './uiStrings'

/**
 * UI (screen text) language. Separate from the spoken-language card setting in langPrefs.ts:
 * this changes the app's labels; spoken languages change what cards say. Sign videos stay ASL.
 */
export const UI_LANGS = [
  { code: 'en', nativeName: 'English', name: 'English', rtl: false },
  { code: 'es', nativeName: 'Español', name: 'Spanish', rtl: false },
  { code: 'zh', nativeName: '简体中文', name: 'Chinese (Simplified)', rtl: false },
  { code: 'vi', nativeName: 'Tiếng Việt', name: 'Vietnamese', rtl: false },
  { code: 'tl', nativeName: 'Tagalog', name: 'Tagalog', rtl: false },
  { code: 'ko', nativeName: '한국어', name: 'Korean', rtl: false },
  { code: 'ar', nativeName: 'العربية', name: 'Arabic', rtl: true },
  { code: 'ru', nativeName: 'Русский', name: 'Russian', rtl: false },
  { code: 'pt', nativeName: 'Português', name: 'Portuguese', rtl: false },
  { code: 'fr', nativeName: 'Français', name: 'French', rtl: false },
] as const
export type UiLang = (typeof UI_LANGS)[number]['code']
export const UI_LANG_KEY = 'bloom:ui-lang'
export const isUiLang = (v: unknown): v is UiLang => UI_LANGS.some((l) => l.code === v)
export const isRtl = (l: UiLang) => UI_LANGS.find((x) => x.code === l)?.rtl ?? false

const TABLES: Record<UiLang, Map<string, string>> = Object.fromEntries(
  UI_LANGS.map((l, i) => [l.code, new Map(ROWS.map((r) => [r[0], r[i]]))]),
) as Record<UiLang, Map<string, string>>

/** Translate an English UI string. Anything not in the table stays English. */
export const translate = (lang: UiLang, en: string): string => TABLES[lang].get(en) ?? en

function load(): UiLang {
  try { const v = localStorage.getItem(UI_LANG_KEY); if (isUiLang(v)) return v } catch { /* private mode */ }
  return 'en'
}
let current: UiLang = load()
const listeners = new Set<() => void>()

/** Keep <html lang> and dir in step, so Arabic reads right-to-left. */
export function applyDocument(lang: UiLang = current) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr'
}
applyDocument()

export const getUiLang = () => current
export function setUiLang(lang: UiLang) {
  if (!isUiLang(lang)) return
  current = lang
  try { localStorage.setItem(UI_LANG_KEY, lang) } catch { /* private mode */ }
  applyDocument()
  listeners.forEach((f) => f())
}
/** Test helper: reload from storage. */
export function resetUiLang() { current = load(); applyDocument(); listeners.forEach((f) => f()) }

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

export function useUiLang() {
  const lang = useSyncExternalStore(subscribe, getUiLang, getUiLang)
  return { lang, rtl: isRtl(lang) }
}
/** `const t = useT(); t('Home')` re-renders when the UI language changes. */
export function useT() {
  const { lang } = useUiLang()
  return (en: string) => translate(lang, en)
}
