import { useCallback, useEffect, useState } from 'react'
import { cleanWord } from './customWords'
import { isAbcPair } from './abc'

/**
 * Parent Practice List: the exact words a parent wants their child to trace, spell and sign.
 * Open to every parent (signed in or signed out, no teacher/staff role needed). Saved on this device in localStorage,
 * per child id, with a device default when no child is picked, so it stays across reloads.
 * A parent's list never touches the teacher's weekly assignments: it only adds the parent's own practice words on top.
 */
export const PRACTICE_LIST_PREFIX = 'bloom:parent-practice-list:'
export const PRACTICE_LIST_EVENT = 'bloom:parent-practice-list'
/** Words plus the 26 alphabet pairs (Aa–Zz), so picking the whole alphabet never pushes out the parent's words. */
export const MAX_LIST_WORDS = 66

/** off = normal Trace order; mine = step through the parent's list; combined = teacher's assignment words, then the parent's extras. */
export type PracticeMode = 'off' | 'mine' | 'combined'
export interface PracticeList { words: string[]; mode: PracticeMode }

export const practiceListKey = (childId?: string | null) => PRACTICE_LIST_PREFIX + (childId || 'device')

/**
 * Letters and single spaces, upper case, up to 24 characters (same rules as the Trace screen),
 * except an alphabet pair "Aa"–"Zz" (capital + the same letter in lowercase), which keeps its mixed case.
 */
export const cleanListWord = (s: string) => { const t = s.trim(); return isAbcPair(t) ? t : cleanWord(s) }

/** Split typed text on commas, new lines or semicolons so a parent can add several words at once. */
export function parseTypedWords(text: string): string[] {
  return text.split(/[,;\n]+/).map(cleanListWord).filter(Boolean)
}

function normalize(raw: unknown): PracticeList {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<PracticeList>
  const words: string[] = []
  for (const w of Array.isArray(o.words) ? o.words : []) {
    const c = typeof w === 'string' ? cleanListWord(w) : ''
    if (c && !words.includes(c) && words.length < MAX_LIST_WORDS) words.push(c)
  }
  const mode: PracticeMode = o.mode === 'mine' || o.mode === 'combined' ? o.mode : 'off'
  return { words, mode: words.length || mode === 'combined' ? mode : 'off' }
}

export function loadPracticeList(childId?: string | null): PracticeList {
  try { return normalize(JSON.parse(localStorage.getItem(practiceListKey(childId)) ?? 'null')) } catch { return { words: [], mode: 'off' } }
}

export function savePracticeList(childId: string | null | undefined, list: PracticeList): PracticeList {
  const clean = normalize(list)
  try { localStorage.setItem(practiceListKey(childId), JSON.stringify(clean)) } catch { /* private mode: keep it for this visit */ }
  try { window.dispatchEvent(new CustomEvent(PRACTICE_LIST_EVENT, { detail: practiceListKey(childId) })) } catch { /* ignore */ }
  return clean
}

export function addToList(words: readonly string[], add: readonly string[]): string[] {
  const out = [...words]
  for (const w of add) { const c = cleanListWord(w); if (c && !out.includes(c) && out.length < MAX_LIST_WORDS) out.push(c) }
  return out
}
export const removeFromList = (words: readonly string[], word: string) => words.filter((w) => w !== cleanListWord(word))
export function moveInList(words: readonly string[], index: number, dir: -1 | 1): string[] {
  const j = index + dir
  if (index < 0 || index >= words.length || j < 0 || j >= words.length) return [...words]
  const out = [...words]; [out[index], out[j]] = [out[j], out[index]]
  return out
}

export interface TeacherItemLike { kind: string; value: string }

/**
 * Teacher's assignment words first (never changed), then the parent's extras that are not already there.
 * Letter pairs (abc) are letter practice, not words, so they stay in the teacher's assignment practice only.
 */
export function combinedWords(teacher: readonly TeacherItemLike[], extras: readonly string[]): string[] {
  return addToList(addToList([], teacher.filter((t) => t.kind !== 'abc').map((t) => t.value)), extras)
}

/** The word after `word` in `seq`, or null when it is the last one or not in the list. */
export function nextInSequence(seq: readonly string[], word: string): string | null {
  const i = seq.indexOf(word)
  return i < 0 ? null : (seq[i + 1] ?? null)
}

/** Live copy of a child's practice list (updates when it is saved anywhere on the page). */
export function usePracticeList(childId?: string | null) {
  const [list, setList] = useState<PracticeList>(() => loadPracticeList(childId))
  useEffect(() => {
    const reload = () => setList(loadPracticeList(childId))
    reload()
    window.addEventListener(PRACTICE_LIST_EVENT, reload)
    window.addEventListener('storage', reload)
    return () => { window.removeEventListener(PRACTICE_LIST_EVENT, reload); window.removeEventListener('storage', reload) }
  }, [childId])
  const save = useCallback((next: PracticeList) => { setList(savePracticeList(childId, next)) }, [childId])
  return { list, save }
}
