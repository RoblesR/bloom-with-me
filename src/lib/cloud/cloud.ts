import { createClient } from '@supabase/supabase-js'
import { IndexedDBStore, MemoryStore, setStore } from '../storage/store'
import { LocalMagicLinkAuth, cleanDisplayName, type AuthBackend, type ParentAccount } from '../auth/auth'
import { readConfig } from './config'
import { SupabaseAuth, type AuthLike, type ParentsTable } from './supabaseAuth'
import { SupabaseStorage, type SupabaseLike } from './supabaseStorage'
import { SyncedStore, type SyncStatus } from './syncedStore'
import { LocalClassroom, SupabaseClassroom, type ClassroomBackend, type ClassroomClient } from '../classroom/backend'
import { LocalRoles, SupabaseRoles, type RolesBackend, type RolesClient } from '../roles/backend'
import type { MyRoles } from '../roles/types'

/**
 * App-wide cloud wiring.
 *  - Supabase configured: real email sign-in, data synced (local-first) per family; org content
 *    (featured signers, sign clips) pulled for everyone, editable by admins only.
 *  - Not configured: local demo mode (stub sign-in, data stays on this device), clearly labeled.
 */
const config = readConfig(import.meta.env as Record<string, string | undefined>)
export const cloudConfigured = !!config

type Listener = (s: SyncStatus, detail?: string) => void
const listeners = new Set<Listener>()
let lastStatus: SyncStatus = config ? 'idle' : 'local-only'
export function onSyncStatus(l: Listener) { listeners.add(l); l(lastStatus); return () => { listeners.delete(l) } }
const emit: Listener = (s, d) => { lastStatus = s; listeners.forEach((l) => l(s, d)) }

const pulledListeners = new Set<() => void>()
/** Called after a pull brought new data down, so screens can re-read. */
export function onPulled(l: () => void) { pulledListeners.add(l); return () => { pulledListeners.delete(l) } }

const client = config
  ? createClient(config.url, config.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
const supa = client as unknown as SupabaseLike | null

const local = typeof indexedDB !== 'undefined' ? new IndexedDBStore() : new MemoryStore()
const synced = config ? new SyncedStore(local, { onStatus: emit }) : null
if (synced) {
  setStore(synced)
  synced.setRemote('org', new SupabaseStorage(supa!, 'org', null))
  if (typeof window !== 'undefined') window.addEventListener('online', () => { synced.push().catch(() => {}) })
}

const parentsTable: ParentsTable | undefined = client
  ? { upsert: async (row, opts) => { const { error } = await client.from('parents').upsert(row, opts); return { error } } }
  : undefined

export const auth: AuthBackend = client
  ? new SupabaseAuth(client.auth as unknown as AuthLike, typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login', parentsTable)
  : new LocalMagicLinkAuth()

async function pullAndNotify() {
  if (!synced) return
  try {
    const { took } = await synced.pull()
    if (took.length) pulledListeners.forEach((l) => l())
  } catch { /* status already reported */ }
}

/** Public content (featured signers, clips) for signed-out visitors too. */
export function startPublicSync() { return pullAndNotify() }

/** Is this signed-in user a Bloom admin? (Demo mode: any signed-in parent, labeled as demo.) */
export async function checkAdmin(parent: ParentAccount | null): Promise<boolean> {
  if (!parent) return false
  if (!supa) return true
  const { data } = await supa.from('admins').select<{ user_id: string }[]>('user_id').eq('user_id', parent.id).maybeSingle()
  return !!data
}

/** Call when a parent signs in (or the app opens with a session): attach their family and sync. */
export async function startFamilySync(parent: ParentAccount, isAdmin: boolean) {
  if (!synced || !client) return
  synced.setAdmin(isAdmin)
  synced.setRemote('family', new SupabaseStorage(supa!, 'family', parent.id))
  const displayName = cleanDisplayName(parent.displayName)
  await client.from('parents').upsert(
    displayName ? { id: parent.id, email: parent.email, display_name: displayName } : { id: parent.id, email: parent.email },
    { onConflict: 'id' },
  )
  await pullAndNotify()
}

/** Call on sign-out: push what's pending, detach, and wipe this family's data from the device. */
export async function stopFamilySync() {
  if (!synced) return
  await synced.push().catch(() => {})
  synced.setRemote('family', null)
  synced.setAdmin(false)
  await synced.clearFamily()
}

/* ───────── Classroom mode ───────── */
let currentUserId: string | null = null
/** App calls this whenever the signed-in user changes. */
export function setCurrentUser(id: string | null) { currentUserId = id }
export const classroom: ClassroomBackend = client
  ? new SupabaseClassroom(client as unknown as ClassroomClient, () => currentUserId)
  : new LocalClassroom(() => currentUserId)

/** Is this signed-in user a teacher? (Supabase: listed in the teachers table. Demo: any signed-in parent.) */
export async function checkTeacher(parent: ParentAccount | null): Promise<boolean> {
  if (!parent) return false
  try { return await classroom.isTeacher(parent.id) } catch { return false }
}

/* ───────── Staff and parent roles ───────── */
export const roles: RolesBackend = client
  ? new SupabaseRoles(client as unknown as RolesClient, () => currentUserId)
  : new LocalRoles(() => currentUserId)

const NO_ROLES: MyRoles = { staff: null, isAdmin: false, linkedChildren: 0 }
/** Staff record, admin flag and linked-children count for the signed-in grown-up. Never throws. */
export async function checkRoles(parent: ParentAccount | null): Promise<MyRoles> {
  if (!parent) return NO_ROLES
  try { return await roles.myRoles() } catch { return NO_ROLES }
}
