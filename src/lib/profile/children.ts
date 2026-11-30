import { getStore, uid } from '../storage/store'
import type { ChildProfile, ChildSex } from './types'
import type { LangCode } from '../i18n/languages'
import { stringsFor, type DayPart } from '../i18n/strings'

const key = (parentId: string) => `children:${parentId}`

export async function listChildren(parentId: string): Promise<ChildProfile[]> {
  return (await getStore().get<ChildProfile[]>(key(parentId))) ?? []
}

export async function addChild(parentId: string, data: { name: string; sex: ChildSex; photo?: Blob; homeLanguages?: LangCode[] }): Promise<ChildProfile> {
  const name = data.name.trim()
  if (!name) throw new Error('Name is required')
  const child: ChildProfile = { id: uid('child_'), parentId, name, sex: data.sex, photo: data.photo, createdAt: Date.now(), ...(data.homeLanguages?.length ? { homeLanguages: data.homeLanguages } : {}) }
  await getStore().set(key(parentId), [...(await listChildren(parentId)), child])
  return child
}

export async function updateChild(child: ChildProfile): Promise<void> {
  const list = await listChildren(child.parentId)
  await getStore().set(key(child.parentId), list.map((c) => (c.id === child.id ? child : c)))
}

export async function removeChild(parentId: string, id: string): Promise<void> {
  await getStore().set(key(parentId), (await listChildren(parentId)).filter((c) => c.id !== id))
}

/** "Good morning, Jayden" (5:00 to 11:59), "Good afternoon, Eva" (12:00 to 16:59), "Good evening, ..." otherwise. */
export function dayPart(at: Date = new Date()): DayPart {
  const h = at.getHours()
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening'
}
export function greeting(name: string, at: Date = new Date(), lang: LangCode = 'en'): string {
  return stringsFor(lang).greeting(dayPart(at), name)
}
