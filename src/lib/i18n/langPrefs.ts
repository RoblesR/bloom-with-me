import { useSyncExternalStore } from 'react'
import { isLangCode, LANG_CODES, type LangCode } from './languages'

/**
 * Which spoken languages are on (1 or 2; the first is the primary and always goes first), and
 * the ACTIVE language: the one the child is using right now. Both languages are presented at
 * the start of every word or loop; repeats and follow-up prompts use the active language.
 *
 * The choice is saved on this device. A family's home languages (on the child profile, synced)
 * are the suggested pair and the default until someone picks on this device.
 */
const KEY = 'bloom:languages'
const ACTIVE_KEY = 'bloom:activeLanguage'
export const MAX_LANGUAGES = 2

export function normalizeLanguages(list: readonly unknown[] | null | undefined): LangCode[] {
  const out: LangCode[] = []
  for (const l of list ?? []) if (isLangCode(l) && !out.includes(l)) out.push(l)
  return out.length ? out.slice(0, MAX_LANGUAGES) : ['en']
}

export function loadLanguages(): LangCode[] | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? normalizeLanguages(JSON.parse(raw)) : null
  } catch { return null }
}
export function saveLanguages(langs: LangCode[]) { localStorage.setItem(KEY, JSON.stringify(normalizeLanguages(langs))) }

/**
 * One tap on a language chip:
 * - not on: turn it on (as the second language; if two are on, it replaces the second)
 * - on, with two on: turn it off (the other stays)
 * - on, alone: stays on (at least one language)
 */
export function toggleLanguage(current: LangCode[], code: LangCode): LangCode[] {
  if (current.includes(code)) return current.length > 1 ? current.filter((c) => c !== code) : current
  return current.length < MAX_LANGUAGES ? [...current, code] : [current[0], code]
}
export const swapLanguages = (current: LangCode[]): LangCode[] => (current.length === 2 ? [current[1], current[0]] : current)

/** Home languages as a suggested pair (English first if it's one of them, so it's the primary). */
export function suggestedPair(home: readonly unknown[] | undefined | null): LangCode[] | null {
  const h = (home ?? []).filter(isLangCode)
  if (!h.length) return null
  return normalizeLanguages(h.includes('en') ? ['en', ...h.filter((x) => x !== 'en')] : h)
}

/** Best guess at the language of typed text, among the ones that are on. */
export function detectLanguage(text: string, on: LangCode[]): LangCode {
  if (/[\u3400-\u9fff]/.test(text) && on.includes('zh')) return 'zh'
  if (on.includes('es') && (/[¿¡ñáéíóúü]/i.test(text) || /\b(hola|quiero|tienes|necesito|gracias|por favor|vamos|mamá|papá|baño|agua|comer|sí)\b/i.test(text))) return 'es'
  return on.includes('en') ? 'en' : on[0]
}

// ---- live store -------------------------------------------------------------------------

interface LangState { langs: LangCode[]; active: LangCode; chosen: boolean }
const listeners = new Set<() => void>()
function initial(): LangState {
  const saved = typeof localStorage !== 'undefined' ? loadLanguages() : null
  const langs = saved ?? ['en']
  let active: LangCode = langs[0]
  try { const a = sessionStorage.getItem(ACTIVE_KEY); if (isLangCode(a) && langs.includes(a)) active = a } catch { /* no storage */ }
  return { langs, active, chosen: !!saved }
}
let state: LangState = initial()
const emit = () => listeners.forEach((l) => l())
function put(next: LangState) {
  state = next
  try { sessionStorage.setItem(ACTIVE_KEY, next.active) } catch { /* no storage */ }
  emit()
}

export const getLanguages = () => state.langs
export const getActiveLanguage = () => state.active
export const languagesChosen = () => state.chosen
export const isBilingual = () => state.langs.length > 1

/** Picker / settings: set the languages (saved on this device). */
export function setLanguages(langs: LangCode[], active?: LangCode) {
  const l = normalizeLanguages(langs)
  saveLanguages(l)
  const a = active && l.includes(active) ? active : l.includes(state.active) ? state.active : l[0]
  put({ langs: l, active: a, chosen: true })
}

/** The child is using this language now (tap, typing, picker). Ignored if it isn't on. */
export function setActiveLanguage(code: LangCode) {
  if (!state.langs.includes(code) || state.active === code) return
  put({ ...state, active: code })
}

/** A child's home languages become the default until someone picks on this device. */
export function applyHomeDefault(home: readonly unknown[] | undefined | null) {
  if (state.chosen) return
  const pair = suggestedPair(home)
  if (pair && pair.join() !== state.langs.join()) put({ langs: pair, active: pair[0], chosen: false })
}

export function subscribeLanguages(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Test helper: reload from storage. */
export function resetLanguageStore() { state = initial(); emit() }

export function useLanguages() {
  const s = useSyncExternalStore(subscribeLanguages, () => state, () => state)
  return { langs: s.langs, active: s.active, chosen: s.chosen, all: LANG_CODES }
}
