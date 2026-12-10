import { createClient } from '@supabase/supabase-js'
import { SupabaseSharedCards, type SharedClient } from '../shared/supabaseSharedCards'
import { clearSharedCards, refreshSharedCards, setSharedCardsBackend, sharedSignSource } from '../shared/sharedCards'
import { registerSignSource } from '../sign/signSource'
registerSignSource(sharedSignSource)
import { IndexedDBStore, MemoryStore, setStore } from '../storage/store'
import { LocalMagicLinkAuth, cleanDisplayName, type AuthBackend, type ParentAccount } from '../auth/auth'
import { readConfig } from './config'
import { AUTH_STORAGE_KEY, createAuthStorage } from '../auth/keepSignedIn'
import { SupabaseAuth, type AuthLike, type ParentsTable } from './supabaseAuth'
import { SupabaseStorage, type SupabaseLike } from './supabaseStorage'
import { SyncedStore, type SyncStatus } from './syncedStore'
import { LocalClassroom, SupabaseClassroom, type ClassroomBackend, type ClassroomClient } from '../classroom/backend'
import { LocalRoles, SupabaseRoles, type RolesBackend, type RolesClient } from '../roles/backend'
import type { MyRoles } from '../roles/types'
import { classifyPushError, setClipBackend, type ClipAccess, type ClipFlush, type IssueResult, type RedeemResult, type SubmitResult } from '../sign/clipAccess'
import { clipStorageKey } from '../sign/signSource'

/**
 * App-wide cloud wiring.
 *  - Supabase configured: real email sign-in, data synced (local-first) per family; org content
 *    (featured signers, sign clips) pulled for everyone, editable by admins only.
 *  - Not configured: local demo mode (stub sign-in, data stays on this device), clearly labeled.
 */
const config = readConfig(import.meta.env as Record<string, string | undefined>)
const authStorageHandle = config ? makeAuthStorage(config.url) : null
/** Sessions saved by older versions used supabase-js's default key; read them once so nobody is signed out by this update. */
function makeAuthStorage(url: string) {
  let legacy: string | undefined
  try { legacy = `sb-${new URL(url).hostname.split('.')[0]}-auth-token` } catch { /* keep undefined */ }
  return createAuthStorage(legacy)
}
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
  ? createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
      // Stable key + our own storage: stay signed in until sign-out or true expiry; "Keep me signed in" OFF uses sessionStorage.
      storageKey: AUTH_STORAGE_KEY,
      storage: authStorageHandle!,
    },
  })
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
  ? new SupabaseAuth(client.auth as unknown as AuthLike, typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login', parentsTable, () => authStorageHandle?.removeItem(AUTH_STORAGE_KEY))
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

/** Is this a signer account (a row in signer_accounts, made by an admin)? Demo mode: any signed-in parent, labeled as demo. */
export async function checkSigner(parent: ParentAccount | null): Promise<boolean> {
  if (!parent) return false
  if (!supa) return true
  try {
    const { data } = await supa.from('signer_accounts').select<{ user_id: string }[]>('user_id').eq('user_id', parent.id).maybeSingle()
    return !!data
  } catch { return false }
}

/** Call when a parent signs in (or the app opens with a session): attach their family and sync. */
export async function startFamilySync(parent: ParentAccount, isAdmin: boolean, isSigner = false) {
  if (!synced || !client) return
  synced.setAdmin(isAdmin || isSigner) // signers may add clips; the database refuses anything else
  synced.setRemote('family', new SupabaseStorage(supa!, 'family', parent.id))
  const displayName = cleanDisplayName(parent.displayName)
  await client.from('parents').upsert(
    displayName ? { id: parent.id, email: parent.email, display_name: displayName } : { id: parent.id, email: parent.email },
    { onConflict: 'id' },
  )
  // Shared cards library (published by the Bloom creator): readable by every signed-in family.
  setSharedCardsBackend(new SupabaseSharedCards(client as unknown as SharedClient))
  void refreshSharedCards()
  await pullAndNotify()
}

/** Call on sign-out: push what's pending, detach, and wipe this family's data from the device. */
export async function stopFamilySync() {
  if (!synced) return
  await synced.push().catch(() => {})
  synced.setRemote('family', null)
  synced.setAdmin(false)
  clearSharedCards()
  setSharedCardsBackend(null)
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

/* ───────── Signer accounts and locked sign clips ───────── */
if (client && synced) {
  setClipBackend({
    async verifyAccess(): Promise<ClipAccess> {
      // getUser() asks the Auth server, so an expired or revoked session is caught here.
      const { data, error } = await client.auth.getUser()
      if (error || !data.user) return { status: 'expired' }
      const uid = data.user.id
      const [admin, signer] = await Promise.all([
        client.from('admins').select('clip_unlocker').eq('user_id', uid).maybeSingle(),
        client.from('signer_accounts').select('user_id').eq('user_id', uid).maybeSingle(),
      ])
      const row = admin.data as { clip_unlocker?: boolean } | null
      if (row) return { status: 'ok', role: 'admin', canUnlock: !!row.clip_unlocker }
      if (signer.data) return { status: 'ok', role: 'signer', canUnlock: false }
      return { status: 'denied' }
    },
    async flush(keys): Promise<ClipFlush> {
      await synced.push()
      for (const k of keys) {
        const m = await synced.meta(k)
        if (!m?.dirty) continue
        const message = synced.errorFor(k)
        if (!message) return { ok: false, reason: 'offline', message: 'Saved on this device. It will upload when you are back online.' }
        return { ok: false, reason: classifyPushError(message), message }
      }
      return { ok: true }
    },
    async discard(keys) {
      for (const k of keys) await synced.discard(k)
      await pullAndNotify()
    },
    async refresh() { await pullAndNotify() },
    async submit(i): Promise<SubmitResult> {
      const form = new FormData()
      form.set('file', i.file); form.set('gloss', i.gloss); form.set('signLanguage', i.signLanguage)
      form.set('name', i.name); form.set('email', i.email); form.set('agreed', 'true')
      if (i.grant) form.set('grant', i.grant)
      const r = await callFunction('submit-clip', form)
      if (r.ok) return { ok: true }
      const message = String(r.data?.message ?? 'Could not save the clip. Please try again.')
      return { ok: false, reason: r.status === 409 ? 'locked' : r.status === 429 ? 'rate' : r.status >= 500 || r.status === 0 ? 'error' : 'invalid', message }
    },
    async redeem(i): Promise<RedeemResult> {
      const r = await callFunction('unlock-code', { action: 'redeem', gloss: i.gloss, signLanguage: i.signLanguage, email: i.email, code: i.code })
      if (r.ok) return { ok: true, grant: String(r.data.grant), email: String(r.data.email) }
      const e = String(r.data?.error ?? '')
      const reason = (['wrong', 'expired', 'used', 'too_many'] as const).find((x) => x === e) ?? (e === 'none' ? 'wrong' : 'error')
      return { ok: false, reason, message: String(r.data?.message ?? 'Could not check the code. Please try again.'), attemptsLeft: Number(r.data?.attemptsLeft ?? 0) }
    },
    async issue(i): Promise<IssueResult> {
      const r = await callFunction('unlock-code', { action: 'issue', gloss: i.gloss, signLanguage: i.signLanguage, email: i.email })
      if (r.ok) return { ok: true, code: String(r.data.code), email: String(r.data.email), expiresAt: String(r.data.expiresAt) }
      return { ok: false, message: String(r.data?.message ?? 'Could not make a code.') }
    },
    async ownerEmail(gloss, sl) {
      const { data } = await client.from('clip_contributions').select('contributor_email').eq('key', clipStorageKey(gloss, sl)).maybeSingle()
      return (data as { contributor_email?: string | null } | null)?.contributor_email ?? null
    },
  })
}

export interface SignerAccountRow { user_id: string; email: string | null; display_name: string | null; created_at: string }

/** Admin: list signer logins. */
export async function listSignerAccounts(): Promise<SignerAccountRow[]> {
  if (!client) return []
  const { data, error } = await client.from('signer_accounts').select('user_id,email,display_name,created_at').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as SignerAccountRow[]
}

/**
 * Admin: ask the create-signer Edge Function (server side) to make a signer login. The function checks that
 * the caller is in public.admins and uses the server-held key. No secret key ever reaches the browser.
 */
export async function createSignerAccount(input: { email: string; password: string; displayName?: string }): Promise<{ email: string }> {
  if (!client) throw new Error('Signer accounts need Supabase. This is demo mode.')
  const { data, error } = await client.functions.invoke('create-signer', { body: input })
  if (error) {
    let detail = ''
    try { const body = await (error as { context?: Response }).context?.json(); detail = body?.message ?? body?.error ?? '' } catch { /* no body */ }
    if (detail === 'admins_only') throw new Error('Only a Bloom admin can create signer accounts.')
    if (detail === 'not_signed_in') throw new Error('Your sign-in expired, please sign in again.')
    throw new Error(detail || error.message)
  }
  return { email: (data as { email: string }).email }
}

/** Calls an Edge Function and returns the JSON body even for 4xx/5xx answers. */
async function callFunction(name: string, body: FormData | Record<string, unknown>): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const { data, error } = await client!.functions.invoke(name, { body })
    if (!error) return { ok: true, status: 200, data: (data ?? {}) as Record<string, unknown> }
    const res = (error as { context?: Response }).context
    let parsed: Record<string, unknown> = {}
    try { parsed = (await res?.json()) ?? {} } catch { /* no JSON body */ }
    return { ok: false, status: res?.status ?? 0, data: parsed }
  } catch (e) {
    return { ok: false, status: 0, data: { message: (e as Error).message } }
  }
}
