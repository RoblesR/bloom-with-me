import { getStore } from '../storage/store'

/** Parent-uploaded photos for places/options/concepts (e.g. their local restaurant), keyed by photoKey. */
const PREFIX = 'photo:'

export async function savePhoto(key: string, blob: Blob) { await getStore().set(PREFIX + key, blob) }
export async function getPhoto(key: string) { return getStore().get<Blob>(PREFIX + key) }
export async function removePhoto(key: string) { await getStore().del(PREFIX + key) }
