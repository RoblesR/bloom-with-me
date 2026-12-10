import { getStore, uid } from '../storage/store'
import { registerCustomTranslation } from '../i18n/translations'
import { setCustomDefinition } from '../cards/definitions'
import { savePhoto } from '../board/photos'
import { phrasePhotoKey } from '../board/plan'
import { listPhrases, addPhrase } from '../phrases/phrases'

/**
 * Words a teacher or parent typed in themselves (Talk board). A custom word is a card the child can trace and practice
 * and that can be part of a day's set. It has NO sign video unless a real one is attached to the word elsewhere
 * (the word view's clip button); the sequence skips the sign step gracefully ("sign video coming soon").
 * Saved in family scope as lessons:custom-words.
 */
export const CUSTOM_WORDS_KEY = 'lessons:custom-words'
export interface CustomWord { id: string; /** Upper-case letters (and single spaces for a short phrase). */ word: string; es?: string; definition?: string; createdAt: number }

/** What the child traces: letters only, upper case, one word (a phrase is traced as its main word). */
export const cleanWord = (s: string) => s.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24)

export async function listCustomWords(): Promise<CustomWord[]> {
  const list = (await getStore().get<CustomWord[]>(CUSTOM_WORDS_KEY)) ?? []
  for (const c of list) registerCustomTranslation(c.word, 'es', c.es)
  return list
}

export interface NewCustomWord { word: string; es?: string; definition?: string; picture?: Blob | null }

/** Add (or replace the details of) a custom word. Also adds it to the Talk board and saves the picture and definition. */
export async function addCustomWord(input: NewCustomWord): Promise<CustomWord | null> {
  const word = cleanWord(input.word)
  if (!word) return null
  const all = await listCustomWords()
  const prev = all.find((c) => c.word === word)
  const entry: CustomWord = { id: prev?.id ?? uid('cw_'), word, es: input.es?.trim() || undefined, definition: input.definition?.trim() || undefined, createdAt: prev?.createdAt ?? Date.now() }
  await getStore().set(CUSTOM_WORDS_KEY, [...all.filter((c) => c.word !== word), entry])
  registerCustomTranslation(word, 'es', entry.es)
  if (entry.definition) await setCustomDefinition(word, entry.definition)
  if (input.picture) await savePhoto(phrasePhotoKey(word), input.picture)
  // The word also shows up on the Talk board as a card (best effort; skipped if it is already there).
  try {
    const have = (await listPhrases()).some((p) => p.text.trim().toLowerCase() === word.toLowerCase())
    if (!have) await addPhrase(word.charAt(0) + word.slice(1).toLowerCase())
  } catch { /* the lesson word still works without the board card */ }
  return entry
}

export async function removeCustomWord(word: string) {
  const all = await listCustomWords()
  await getStore().set(CUSTOM_WORDS_KEY, all.filter((c) => c.word !== cleanWord(word)))
  registerCustomTranslation(word, 'es', undefined)
}
