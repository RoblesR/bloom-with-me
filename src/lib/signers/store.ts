import { getStore, uid } from '../storage/store'
import { clipSignLanguage, parseClipId, registerSignSource, type SignSource } from '../sign/signSource'
import type { SignLanguageCode } from '../i18n/languages'
import type { SignClip } from '../sign/types'
import { signerClipsToManifest } from './manifest'
import { payPeriod, DEFAULT_RATE, type ActivityCounts } from './payouts'
import type { FeaturedSigner, PayoutEntry, SignerSession } from './types'

const SIGNERS = 'signers'
const SESSIONS = 'signer-sessions'
const PAYOUTS = 'signer-payouts'
const ACTIVITY = 'signer-activity'
/** Public snapshots (no pay rates, no hours, only published signers with a signed release). */
const PUBLIC_SIGNERS = 'public:signers'
const PUBLIC_SESSIONS = 'public:sessions'

export function toPublicSigner(s: FeaturedSigner): FeaturedSigner {
  return {
    id: s.id, name: s.name, bio: s.bio, photo: s.photo, avatarId: s.avatarId, links: s.links,
    identity: s.shareIdentity ? s.identity : undefined, shareIdentity: s.shareIdentity,
    release: s.release, published: true, hourlyRate: 0, bonusRule: { kind: 'none' }, createdAt: s.createdAt,
  }
}

export const isPublicSigner = (s: FeaturedSigner) => s.published && s.release.status === 'signed'

/** Rebuilds the public snapshots. Called after every admin change, so withdrawals take effect immediately. */
export async function publishSnapshots() {
  const signers = (await listSigners()).filter(isPublicSigner)
  const ids = new Set(signers.map((s) => s.id))
  const sessions = (await listSessions()).filter((x) => ids.has(x.signerId)).map((x) => ({ ...x, hours: 0 }))
  await getStore().set(PUBLIC_SIGNERS, signers.map(toPublicSigner))
  await getStore().set(PUBLIC_SESSIONS, sessions)
}

/** What families and visitors see. Readable by everyone; contains no pay data. */
export async function listPublicSigners(): Promise<FeaturedSigner[]> { return (await getStore().get<FeaturedSigner[]>(PUBLIC_SIGNERS)) ?? [] }
export async function listPublicSessions(signerId?: string): Promise<SignerSession[]> {
  const all = (await getStore().get<SignerSession[]>(PUBLIC_SESSIONS)) ?? []
  return signerId ? all.filter((s) => s.signerId === signerId) : all
}

export async function listSigners(): Promise<FeaturedSigner[]> { return (await getStore().get<FeaturedSigner[]>(SIGNERS)) ?? [] }
/** Persists the list; array order is the display order. */
export async function saveSigners(list: FeaturedSigner[]) { await getStore().set(SIGNERS, list); await publishSnapshots() }

export function newSigner(name: string): FeaturedSigner {
  return {
    id: uid('s_'), name: name.trim(), bio: '', links: [], shareIdentity: false,
    release: { status: 'not-sent' }, published: false, hourlyRate: DEFAULT_RATE, bonusRule: { kind: 'none' }, createdAt: Date.now(),
  }
}

export async function upsertSigner(s: FeaturedSigner) {
  const list = await listSigners()
  await saveSigners(list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s])
}

export async function removeSigner(id: string) {
  await saveSigners((await listSigners()).filter((s) => s.id !== id))
  await getStore().set(SESSIONS, (await listSessions()).filter((x) => x.signerId !== id))
  await publishSnapshots()
}

export async function listSessions(signerId?: string): Promise<SignerSession[]> {
  const all = (await getStore().get<SignerSession[]>(SESSIONS)) ?? []
  return signerId ? all.filter((s) => s.signerId === signerId) : all
}

export async function upsertSession(s: SignerSession) {
  const all = await listSessions()
  await getStore().set(SESSIONS, all.some((x) => x.id === s.id) ? all.map((x) => (x.id === s.id ? s : x)) : [...all, s])
  await publishSnapshots()
}

export async function removeSession(id: string) {
  await getStore().set(SESSIONS, (await listSessions()).filter((s) => s.id !== id))
  await publishSnapshots()
}

export async function listPayouts(): Promise<PayoutEntry[]> { return (await getStore().get<PayoutEntry[]>(PAYOUTS)) ?? [] }
export async function addPayout(e: Omit<PayoutEntry, 'id'>) { await getStore().set(PAYOUTS, [...(await listPayouts()), { ...e, id: uid('pay_') }]) }
export async function removePayout(id: string) { await getStore().set(PAYOUTS, (await listPayouts()).filter((e) => e.id !== id)) }

/** Counts clip plays per signer per pay period (feeds the optional usage bonus). */
export async function recordClipUse(signerId: string, at = new Date()) {
  const store = getStore()
  const a = (await store.get<ActivityCounts>(ACTIVITY)) ?? {}
  const period = payPeriod(at.toLocaleDateString('en-CA')).key
  const cur = a[signerId]?.[period] ?? { verifiedClips: 0, uses: 0 }
  a[signerId] = { ...(a[signerId] ?? {}), [period]: { ...cur, uses: cur.uses + 1 } }
  await store.set(ACTIVITY, a)
}

/** Usage from recordClipUse plus verified clips counted by the day they were verified. */
export async function activityCounts(): Promise<ActivityCounts> {
  const a = structuredCloneSafe((await getStore().get<ActivityCounts>(ACTIVITY)) ?? {})
  for (const s of await listSessions()) {
    for (const c of s.clips) {
      if (!c.verified || !c.verifiedAt) continue
      const period = payPeriod(new Date(c.verifiedAt).toLocaleDateString('en-CA')).key
      const cur = a[s.signerId]?.[period] ?? { verifiedClips: 0, uses: 0 }
      a[s.signerId] = { ...(a[s.signerId] ?? {}), [period]: { ...cur, verifiedClips: cur.verifiedClips + 1 } }
    }
  }
  return a
}
const structuredCloneSafe = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

const urlCache = new WeakMap<Blob, string>()
function blobUrl(b: Blob): string {
  let u = urlCache.get(b)
  if (!u) { u = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(b) : 'blob:local'; urlCache.set(b, u) }
  return u
}

/** Playable URL for a session clip: its own file, or the session video (time range in startSec/endSec). */
export function clipUrl(session: SignerSession, clip: SignerSession['clips'][number]): string | null {
  if (clip.file) return blobUrl(clip.file)
  if (session.video) return blobUrl(session.video)
  return session.videoUrl ?? null
}

/** Featured-signer clips for playback, read from the public snapshots (what every family can see). */
export async function featuredSignerClips(): Promise<SignClip[]> {
  return signerClipsToManifest(await listPublicSigners(), await listPublicSessions(), clipUrl)
}

/** Featured signers' released clips become sign library content automatically. */
export class FeaturedSignerSource implements SignSource {
  readonly id = 'featured-signers'
  async resolve(gloss: string, signLanguage?: SignLanguageCode) {
    const id = parseClipId(gloss, signLanguage)
    const all = (await featuredSignerClips()).filter((c) => c.gloss === id.gloss && clipSignLanguage(c) === id.signLanguage)
    return all.find((c) => c.verified) ?? all[0] ?? null
  }
  async list() { return featuredSignerClips() }
}

registerSignSource(new FeaturedSignerSource())
