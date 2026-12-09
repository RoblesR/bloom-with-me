import { getStore, uid } from '../storage/store'
import type { PictogramId } from '../board/concepts'

/** The three starter subjects. Families can swap in others of the same kinds. */
export type SubjectKind = 'food' | 'animals' | 'places'

export interface LessonCard {
  id: string
  word: string
  pictogram: PictogramId
  /** Optional family photo (data URL). Our own pictogram is still the fallback. */
  photo?: string
}

export interface LessonSubject {
  id: string
  kind: SubjectKind
  title: string
  /** English frame with a ___ slot, e.g. "I want to eat ___". */
  frame: string
  cards: LessonCard[]
}

export interface WeekPlan {
  week: number
  subjects: LessonSubject[]
}

export interface WeekProgress {
  childId: string
  week: number
  /** Lesson card ids the child has finished (WordLoop + sentence). */
  done: string[]
}

export const FRAMES: Record<SubjectKind, { title: string; frame: string }> = {
  food: { title: 'Food', frame: 'I want to eat ___' },
  animals: { title: 'Animals', frame: 'I see a ___' },
  places: { title: 'Places', frame: 'I want to go to ___' },
}

export const CARD_LIBRARY: Record<SubjectKind, { word: string; pictogram: PictogramId }[]> = {
  food: [
    { word: 'APPLE', pictogram: 'apple' },
    { word: 'BANANA', pictogram: 'banana' },
    { word: 'ORANGE', pictogram: 'orange' },
    { word: 'GRAPES', pictogram: 'grapes' },
    { word: 'CARROT', pictogram: 'carrot' },
    { word: 'BROCCOLI', pictogram: 'broccoli' },
  ],
  animals: [
    { word: 'DOG', pictogram: 'dog' },
    { word: 'CAT', pictogram: 'cat' },
    { word: 'BIRD', pictogram: 'bird' },
    { word: 'FISH', pictogram: 'fish' },
    { word: 'HORSE', pictogram: 'horse' },
    { word: 'COW', pictogram: 'cow' },
  ],
  places: [
    { word: 'RESTROOM', pictogram: 'restroom-any' },
    { word: 'PARK', pictogram: 'park' },
    { word: 'HOME', pictogram: 'home' },
    { word: 'SCHOOL', pictogram: 'school' },
    { word: 'STORE', pictogram: 'store' },
  ],
}

const VOWEL = /^[aeiou]/i

/** "an apple", "a dog", "the park"; home and school drop the article. */
export function articleFor(word: string, kind: SubjectKind): string {
  const w = word.trim().toLowerCase()
  if (kind === 'places') return (w === 'home' || w === 'school') ? '' : 'the'
  return VOWEL.test(w) ? 'an' : 'a'
}

/** Fill a sentence frame. "I want to go to ___" + home → "I want to go home". */
export function fillFrame(frame: string, word: string, kind: SubjectKind): string {
  const w = word.trim().toLowerCase()
  if (kind === 'places' && w === 'home' && /go to\s*___/i.test(frame)) return frame.replace(/go to\s*___/i, 'go home')
  const art = articleFor(word, kind)
  // "I see a ___" already has an article; keep or adjust a/an for the word.
  if (/\b(an?)\s*___/i.test(frame)) {
    const use = art === 'an' ? 'an' : 'a'
    return frame.replace(/\b(an?)\s*___/i, `${use} ${w}`)
  }
  const slot = art ? `${art} ${w}` : w
  return frame.replace('___', slot)
}

export function lessonTitleOf(week: number, subject: LessonSubject): string {
  return `Week ${week}: ${subject.title} — Sign & Trace`
}

function subjectOf(kind: SubjectKind, words = CARD_LIBRARY[kind]): LessonSubject {
  const meta = FRAMES[kind]
  return {
    id: uid('subj_'),
    kind,
    title: meta.title,
    frame: meta.frame,
    cards: words.map((c) => ({ id: uid('card_'), word: c.word, pictogram: c.pictogram })),
  }
}

/** Seed week: Food, Animals, Places, each with a starter set of cards. */
export function defaultWeek(week = 1): WeekPlan {
  return {
    week,
    subjects: [subjectOf('food'), subjectOf('animals'), subjectOf('places')],
  }
}

export function isValidPlan(p: WeekPlan | null | undefined): p is WeekPlan {
  return !!p && Array.isArray(p.subjects) && p.subjects.length === 3 && p.subjects.every((s) => s && s.frame && Array.isArray(s.cards))
}

/**
 * Templates live at public:lessons:week:N (org; only admins can push).
 * Family overrides live at lessons:week:N and win when present.
 * Class-level overrides are not stored yet (no current-class context on Homework).
 */
export const orgWeekKey = (week: number) => `public:lessons:week:${week}`
export const familyWeekKey = (week: number) => `lessons:week:${week}`
export const progressKey = (childId: string) => `lessons:progress:${childId}`

export async function getWeekPlan(week: number): Promise<WeekPlan> {
  const store = getStore()
  const family = await store.get<WeekPlan>(familyWeekKey(week))
  if (isValidPlan(family)) return { ...family, week }
  const org = await store.get<WeekPlan>(orgWeekKey(week))
  if (isValidPlan(org)) return { ...org, week }
  return defaultWeek(week)
}

export async function saveFamilyWeek(plan: WeekPlan): Promise<void> {
  await getStore().set(familyWeekKey(plan.week), { ...plan, subjects: plan.subjects })
}

export async function saveOrgWeek(plan: WeekPlan): Promise<void> {
  await getStore().set(orgWeekKey(plan.week), { ...plan, subjects: plan.subjects })
}

export async function clearFamilyWeek(week: number): Promise<void> {
  await getStore().del(familyWeekKey(week))
}

/** Highest set (week) number. */
export const MAX_SET = 40
/** The set each child is on. Only a grown-up moves it (no timer). Synced with the rest of lessons:* (family scope). */
export const currentSetKey = (childId: string) => `lessons:current:${childId}`

export async function getCurrentSet(childId: string): Promise<number> {
  const n = Number(await getStore().get<number>(currentSetKey(childId)))
  return Number.isFinite(n) && n >= 1 ? Math.min(MAX_SET, Math.floor(n)) : 1
}
/** Mark the child's current set as learned: moves them to set+1 (capped at MAX_SET). Returns the new set. */
export async function advanceCurrentSet(childId: string): Promise<number> {
  const next = Math.min(MAX_SET, (await getCurrentSet(childId)) + 1)
  await getStore().set(currentSetKey(childId), next)
  return next
}

export async function getProgress(childId: string, week: number): Promise<WeekProgress> {
  const all = (await getStore().get<WeekProgress[]>(progressKey(childId))) ?? []
  return all.find((p) => p.week === week) ?? { childId, week, done: [] }
}

export async function markCardDone(childId: string, week: number, cardId: string): Promise<WeekProgress> {
  const store = getStore()
  const all = (await store.get<WeekProgress[]>(progressKey(childId))) ?? []
  const cur = all.find((p) => p.week === week) ?? { childId, week, done: [] }
  if (!cur.done.includes(cardId)) cur.done = [...cur.done, cardId]
  const next = [...all.filter((p) => p.week !== week), cur]
  await store.set(progressKey(childId), next)
  return cur
}

export function moveCard(cards: LessonCard[], id: string, dir: -1 | 1): LessonCard[] {
  const i = cards.findIndex((c) => c.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= cards.length) return cards
  const next = [...cards]
  const [c] = next.splice(i, 1)
  next.splice(j, 0, c)
  return next
}
