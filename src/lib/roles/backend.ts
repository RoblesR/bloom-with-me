import { getStore, uid } from '../storage/store'
import type { Classroom, RosterStudent } from '../classroom/types'
import { canOpenStaff, normInviteCode, INVITE_RE, staffScope, summarizeWork, visibleStudents } from './work'
import type { Invite, MyRoles, ParentLink, Review, ReviewStatus, StaffMember, StaffRole, StudentRef, StudentWork, WorkRow } from './types'

export interface RolesBackend {
  readonly mode: 'demo' | 'supabase'
  myRoles(): Promise<MyRoles>
  // staff
  staffClassrooms(): Promise<{ id: string; name: string }[]>
  /** Consented students in this staff member's classes (empty for non-staff). */
  staffRoster(): Promise<StudentRef[]>
  studentWork(s: StudentRef): Promise<StudentWork>
  markReviewed(s: StudentRef, status: ReviewStatus): Promise<void>
  createInvite(s: StudentRef): Promise<Invite>
  listInvites(s: StudentRef): Promise<Invite[]>
  linkedParentCount(s: StudentRef): Promise<number>
  // parent (read-only view of linked children)
  redeemInvite(code: string): Promise<ParentLink>
  myLinks(): Promise<ParentLink[]>
  unlink(l: Pick<StudentRef, 'ownerId' | 'childId'>): Promise<void>
  // admin
  listStaff(): Promise<StaffMember[]>
  addStaff(input: { email: string; displayName: string; role: StaffRole; allClasses: boolean; classroomIds: string[] }): Promise<void>
  updateStaff(userId: string, input: { role: StaffRole; allClasses: boolean; classroomIds: string[] }): Promise<void>
  removeStaff(userId: string): Promise<void>
}

const day = 86_400_000
export const INVITE_DAYS = 14
const makeCode = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
const BAD_CODE = "That link code is not valid or has expired. Ask your child's teacher for a new one."

/* ───────────────────────── Demo (this device only) ───────────────────────── */

interface LocalInvite extends Invite { createdBy: string; redeemedBy: string | null }
interface LocalLink extends ParentLink { parentUserId: string }

/**
 * Demo mode (no Supabase): everything stays on this device. Like the classroom demo, any signed-in grown-up
 * can try the staff side (all classes, with admin tools) and the parent side. Scoping and one-use codes still apply.
 */
export class LocalRoles implements RolesBackend {
  readonly mode = 'demo' as const
  private readonly userId: () => string | null
  private readonly now: () => number
  private readonly demoIsAdmin: boolean
  constructor(userId: () => string | null, opts: { now?: () => number; demoIsAdmin?: boolean } = {}) {
    this.userId = userId; this.now = opts.now ?? Date.now; this.demoIsAdmin = opts.demoIsAdmin ?? true
  }
  private me() { const u = this.userId(); if (!u) throw new Error('Sign in first.'); return u }
  private get<T>(k: string, d: T) { return getStore().get<T>(k).then((v) => v ?? d) }
  private rooms() { return this.get<(Classroom & { teacherId: string })[]>('classroom:rooms', []) }
  private students() { return this.get<RosterStudent[]>('classroom:students', []) }
  private staffList() { return this.get<StaffMember[]>('roles:staff', []) }
  private invites() { return this.get<LocalInvite[]>('roles:invites', []) }
  private links() { return this.get<LocalLink[]>('roles:links', []) }
  private reviews(s: Pick<StudentRef, 'ownerId' | 'childId'>) { return this.get<Review[]>(`roles:reviews:${s.ownerId}:${s.childId}`, []) }

  /** Demo: the listed staff record if there is one, else a demo all-classes staff record. */
  private async meAsStaff(): Promise<StaffMember | null> {
    const me = this.userId(); if (!me) return null
    const listed = (await this.staffList()).find((s) => s.userId === me)
    if (listed) return listed
    return this.demoIsAdmin ? { userId: me, displayName: 'Demo staff', role: 'staff', allClasses: true, classroomIds: [] } : null
  }
  private async scope() {
    const me = this.userId(); if (!me) return new Set<string>()
    return staffScope(me, await this.meAsStaff(), this.demoIsAdmin, await this.rooms())
  }
  private async assertStaffSees(s: Pick<StudentRef, 'ownerId' | 'childId'>) {
    const ok = visibleStudents(await this.scope(), await this.students()).some((x) => x.parentId === s.ownerId && x.childId === s.childId)
    if (!ok) throw new Error('This student is not in your classes.')
  }
  private async assertCanView(s: Pick<StudentRef, 'ownerId' | 'childId'>) {
    const me = this.me()
    if (s.ownerId === me) return
    if ((await this.links()).some((l) => l.parentUserId === me && l.ownerId === s.ownerId && l.childId === s.childId)) return
    await this.assertStaffSees(s)
  }

  async myRoles(): Promise<MyRoles> {
    const me = this.userId()
    if (!me) return { staff: null, isAdmin: false, linkedChildren: 0 }
    return { staff: await this.meAsStaff(), isAdmin: this.demoIsAdmin, linkedChildren: (await this.links()).filter((l) => l.parentUserId === me).length }
  }
  async staffClassrooms() {
    const scope = await this.scope()
    return (await this.rooms()).filter((r) => scope.has(r.id)).map((r) => ({ id: r.id, name: r.name }))
  }
  async staffRoster() {
    const roles = await this.myRoles()
    if (!canOpenStaff(roles)) return []
    const rooms = await this.rooms()
    return visibleStudents(await this.scope(), await this.students()).map((s) => ({
      ownerId: s.parentId, childId: s.childId, displayName: s.displayName, classroomId: s.classroomId, classroomName: rooms.find((r) => r.id === s.classroomId)?.name,
    }))
  }
  async studentWork(s: StudentRef) {
    await this.assertCanView(s)
    const store = getStore()
    const keys = [
      ...(await store.keys(`tracing:${s.childId}:`)), `lessons:progress:${s.childId}`,
      ...(await store.keys('confusion:')), ...(await store.keys('lessons:week:')),
    ]
    const rows: WorkRow[] = await Promise.all(keys.map(async (key) => ({ key, value: await store.get(key) })))
    return summarizeWork(s.childId, rows.filter((r) => r.value != null), await this.reviews(s))
  }
  async markReviewed(s: StudentRef, status: ReviewStatus) {
    await this.assertStaffSees(s)
    const staff = await this.meAsStaff()
    const r: Review = { id: uid('rv_'), status, reviewerName: staff?.displayName || 'Bloom team', at: this.now() }
    await getStore().set(`roles:reviews:${s.ownerId}:${s.childId}`, [r, ...(await this.reviews(s))].slice(0, 50))
  }
  async createInvite(s: StudentRef) {
    const me = this.me()
    if (s.ownerId !== me) await this.assertStaffSees(s)
    const inv: LocalInvite = { code: makeCode(), ownerId: s.ownerId, childId: s.childId, displayName: s.displayName.slice(0, 40), expiresAt: this.now() + INVITE_DAYS * day, redeemedAt: null, createdBy: me, redeemedBy: null }
    await getStore().set('roles:invites', [...(await this.invites()), inv])
    return strip(inv)
  }
  async listInvites(s: StudentRef) {
    const me = this.me()
    return (await this.invites()).filter((i) => i.ownerId === s.ownerId && i.childId === s.childId && (i.createdBy === me || i.ownerId === me)).map(strip)
  }
  async linkedParentCount(s: StudentRef) {
    return (await this.links()).filter((l) => l.ownerId === s.ownerId && l.childId === s.childId).length
  }
  async redeemInvite(code: string) {
    const me = this.me()
    const c = normInviteCode(code)
    if (!INVITE_RE.test(c)) throw new Error(BAD_CODE)
    const all = await this.invites()
    const inv = all.find((i) => i.code === c)
    if (!inv || inv.redeemedAt || inv.expiresAt < this.now()) throw new Error(BAD_CODE)
    const links = await this.links()
    if (links.some((l) => l.parentUserId === me && l.ownerId === inv.ownerId && l.childId === inv.childId)) throw new Error(`You're already linked to ${inv.displayName}.`)
    const link: LocalLink = { parentUserId: me, ownerId: inv.ownerId, childId: inv.childId, displayName: inv.displayName, linkedAt: this.now() }
    await getStore().set('roles:invites', all.map((i) => (i.code === c ? { ...i, redeemedAt: this.now(), redeemedBy: me } : i)))
    await getStore().set('roles:links', [...links, link])
    const { parentUserId: _p, ...pub } = link; void _p
    return pub
  }
  async myLinks() {
    const me = this.userId(); if (!me) return []
    return (await this.links()).filter((l) => l.parentUserId === me).map(({ parentUserId: _p, ...l }) => { void _p; return l })
  }
  async unlink(l: Pick<StudentRef, 'ownerId' | 'childId'>) {
    const me = this.me()
    await getStore().set('roles:links', (await this.links()).filter((x) => !(x.parentUserId === me && x.ownerId === l.ownerId && x.childId === l.childId)))
  }
  async listStaff() { this.assertAdmin(); return this.staffList() }
  async addStaff(input: { email: string; displayName: string; role: StaffRole; allClasses: boolean; classroomIds: string[] }) {
    this.assertAdmin()
    const email = input.email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter the staff member\u2019s email.')
    const list = (await this.staffList()).filter((s) => s.email !== email)
    await getStore().set('roles:staff', [...list, { userId: `demo:${email}`, email, displayName: input.displayName.trim().slice(0, 80), role: input.role, allClasses: input.allClasses, classroomIds: input.allClasses ? [] : input.classroomIds }])
  }
  async updateStaff(userId: string, input: { role: StaffRole; allClasses: boolean; classroomIds: string[] }) {
    this.assertAdmin()
    await getStore().set('roles:staff', (await this.staffList()).map((s) => (s.userId === userId ? { ...s, ...input, classroomIds: input.allClasses ? [] : input.classroomIds } : s)))
  }
  async removeStaff(userId: string) { this.assertAdmin(); await getStore().set('roles:staff', (await this.staffList()).filter((s) => s.userId !== userId)) }
  private assertAdmin() { if (!this.demoIsAdmin) throw new Error('Only Bloom admins can manage staff.') }
}

const strip = ({ createdBy: _c, redeemedBy: _r, ...i }: LocalInvite): Invite => { void _c; void _r; return i }

/* ───────────────────────── Supabase ───────────────────────── */

type Res<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>
export interface RolesQuery<T = unknown> extends Res<T> {
  select(cols?: string): RolesQuery<T>
  insert(v: unknown): RolesQuery<T>
  update(v: unknown): RolesQuery<T>
  delete(): RolesQuery<T>
  eq(c: string, v: unknown): RolesQuery<T>
  in(c: string, v: unknown[]): RolesQuery<T>
  like(c: string, v: string): RolesQuery<T>
  order(c: string, o?: unknown): RolesQuery<T>
  single(): RolesQuery<T>
  maybeSingle(): RolesQuery<T>
}
/** The slice of supabase-js used here (so tests can pass a fake). */
export interface RolesClient { from(table: string): RolesQuery<any> } // eslint-disable-line @typescript-eslint/no-explicit-any

const ok = <T,>(r: { data: T | null; error: { message: string; code?: string } | null }): T => {
  if (r.error) throw new Error(r.error.code === '22023' ? BAD_CODE : r.error.message)
  return r.data as T
}
// PostgREST LIKE: escape the LIKE wildcards inside a child id.
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

interface StaffRow { user_id: string; display_name: string | null; role: StaffRole; all_classes: boolean }
interface InviteRow { code: string; owner_id: string; child_id: string; display_name: string; expires_at: string; redeemed_at: string | null }
interface LinkRow { owner_id: string; child_id: string; display_name: string; created_at: string }
const toInvite = (r: InviteRow): Invite => ({ code: r.code, ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name, expiresAt: Date.parse(r.expires_at), redeemedAt: r.redeemed_at ? Date.parse(r.redeemed_at) : null })
const toLink = (r: LinkRow): ParentLink => ({ ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name, linkedAt: Date.parse(r.created_at) })

/** Every rule here is also enforced by row-level security (supabase/migrations/*_roles.sql); the app only asks. */
export class SupabaseRoles implements RolesBackend {
  readonly mode = 'supabase' as const
  private readonly db: RolesClient
  private readonly userId: () => string | null
  constructor(db: RolesClient, userId: () => string | null) { this.db = db; this.userId = userId }
  private me() { const u = this.userId(); if (!u) throw new Error('Sign in first.'); return u }

  async myRoles(): Promise<MyRoles> {
    const me = this.userId()
    if (!me) return { staff: null, isAdmin: false, linkedChildren: 0 }
    const [staffRow, admin, links, rooms] = await Promise.all([
      this.db.from('staff_members').select('user_id,display_name,role,all_classes').eq('user_id', me).maybeSingle(),
      this.db.from('admins').select('user_id').eq('user_id', me).maybeSingle(),
      this.db.from('parent_links').select('child_id').eq('parent_user_id', me),
      this.db.from('staff_classrooms').select('classroom_id').eq('staff_id', me),
    ])
    const s = ok<StaffRow | null>(staffRow)
    const classroomIds = (ok<{ classroom_id: string }[] | null>(rooms) ?? []).map((r) => r.classroom_id)
    return {
      staff: s ? { userId: s.user_id, displayName: s.display_name ?? '', role: s.role, allClasses: s.all_classes, classroomIds } : null,
      isAdmin: !!ok(admin),
      linkedChildren: (ok<unknown[] | null>(links) ?? []).length,
    }
  }
  async staffClassrooms() {
    return ok<{ id: string; name: string }[]>(await this.db.from('classrooms').select('id,name').order('name')) ?? []
  }
  async staffRoster() {
    this.me()
    const roles = await this.myRoles()
    if (!canOpenStaff(roles)) return []
    const rooms = await this.staffClassrooms()
    // Classes this person teaches are in scope only if they are staff; RLS already returns just the scope.
    const scope = new Set(rooms.map((r) => r.id))
    const rows = ok<{ classroom_id: string; child_id: string; parent_id: string; display_name: string }[]>(
      await this.db.from('classroom_students').select('classroom_id,child_id,parent_id,display_name').eq('parent_consent', true).order('display_name'),
    ) ?? []
    return rows.filter((r) => scope.has(r.classroom_id)).map((r) => ({
      ownerId: r.parent_id, childId: r.child_id, displayName: r.display_name, classroomId: r.classroom_id, classroomName: rooms.find((x) => x.id === r.classroom_id)?.name,
    }))
  }
  async studentWork(s: StudentRef) {
    const q = () => this.db.from('family_kv').select('key,value').eq('parent_id', s.ownerId).eq('deleted', false)
    const [tracing, progress, confusion, plans, reviews] = await Promise.all([
      q().like('key', `tracing:${likeEsc(s.childId)}:%`),
      q().eq('key', `lessons:progress:${s.childId}`),
      q().like('key', 'confusion:%'),
      q().like('key', 'lessons:week:%'),
      this.db.from('student_reviews').select('id,status,reviewer_name,reviewed_at').eq('owner_id', s.ownerId).eq('child_id', s.childId).order('reviewed_at', { ascending: false }),
    ])
    const rows = [tracing, progress, confusion, plans].flatMap((r) => ok<WorkRow[] | null>(r) ?? [])
    const rv = (ok<{ id: string; status: ReviewStatus; reviewer_name: string | null; reviewed_at: string }[] | null>(reviews) ?? [])
      .map((r) => ({ id: r.id, status: r.status, reviewerName: r.reviewer_name ?? 'Bloom team', at: Date.parse(r.reviewed_at) }))
    return summarizeWork(s.childId, rows, rv)
  }
  async markReviewed(s: StudentRef, status: ReviewStatus) {
    ok(await this.db.from('student_reviews').insert({ owner_id: s.ownerId, child_id: s.childId, status }))
  }
  async createInvite(s: StudentRef) {
    return toInvite(ok<InviteRow>(await this.db.from('parent_invites').insert({ owner_id: s.ownerId, child_id: s.childId, display_name: s.displayName.slice(0, 40) })
      .select('code,owner_id,child_id,display_name,expires_at,redeemed_at').single()))
  }
  async listInvites(s: StudentRef) {
    return (ok<InviteRow[] | null>(await this.db.from('parent_invites').select('code,owner_id,child_id,display_name,expires_at,redeemed_at')
      .eq('owner_id', s.ownerId).eq('child_id', s.childId).order('created_at', { ascending: false })) ?? []).map(toInvite)
  }
  async linkedParentCount(s: StudentRef) {
    return (ok<unknown[] | null>(await this.db.from('parent_links').select('parent_user_id').eq('owner_id', s.ownerId).eq('child_id', s.childId)) ?? []).length
  }
  async redeemInvite(code: string) {
    this.me()
    const c = normInviteCode(code)
    if (!INVITE_RE.test(c)) throw new Error(BAD_CODE)
    const r = await this.db.from('parent_links').insert({ invite_code: c }).select('owner_id,child_id,display_name,created_at').single()
    if (r.error?.code === '23505') throw new Error("You're already linked to this child.")
    return toLink(ok<LinkRow>(r))
  }
  async myLinks() {
    const me = this.userId(); if (!me) return []
    return (ok<LinkRow[] | null>(await this.db.from('parent_links').select('owner_id,child_id,display_name,created_at').eq('parent_user_id', me).order('created_at')) ?? []).map(toLink)
  }
  async unlink(l: Pick<StudentRef, 'ownerId' | 'childId'>) {
    ok(await this.db.from('parent_links').delete().eq('parent_user_id', this.me()).eq('owner_id', l.ownerId).eq('child_id', l.childId))
  }
  async listStaff() {
    const rows = ok<StaffRow[] | null>(await this.db.from('staff_members').select('user_id,display_name,role,all_classes').order('created_at')) ?? []
    if (!rows.length) return []
    const ids = rows.map((r) => r.user_id)
    const [emails, rooms] = await Promise.all([
      this.db.from('parents').select('id,email').in('id', ids),
      this.db.from('staff_classrooms').select('staff_id,classroom_id').in('staff_id', ids),
    ])
    const em = new Map((ok<{ id: string; email: string | null }[] | null>(emails) ?? []).map((e) => [e.id, e.email]))
    const rm = ok<{ staff_id: string; classroom_id: string }[] | null>(rooms) ?? []
    return rows.map((r) => ({ userId: r.user_id, email: em.get(r.user_id) ?? null, displayName: r.display_name ?? '', role: r.role, allClasses: r.all_classes, classroomIds: rm.filter((x) => x.staff_id === r.user_id).map((x) => x.classroom_id) }))
  }
  async addStaff(input: { email: string; displayName: string; role: StaffRole; allClasses: boolean; classroomIds: string[] }) {
    const email = input.email.trim().toLowerCase()
    const acct = ok<{ id: string } | null>(await this.db.from('parents').select('id').eq('email', email).maybeSingle())
    if (!acct) throw new Error(`No Bloom account for ${email} yet. Ask them to sign in once with that email, then add them here.`)
    ok(await this.db.from('staff_members').insert({ user_id: acct.id, display_name: input.displayName.trim().slice(0, 80) || null, role: input.role, all_classes: input.allClasses }))
    if (!input.allClasses && input.classroomIds.length) await this.setRooms(acct.id, input.classroomIds)
  }
  async updateStaff(userId: string, input: { role: StaffRole; allClasses: boolean; classroomIds: string[] }) {
    ok(await this.db.from('staff_members').update({ role: input.role, all_classes: input.allClasses }).eq('user_id', userId))
    await this.setRooms(userId, input.allClasses ? [] : input.classroomIds)
  }
  private async setRooms(userId: string, ids: string[]) {
    ok(await this.db.from('staff_classrooms').delete().eq('staff_id', userId))
    if (ids.length) ok(await this.db.from('staff_classrooms').insert(ids.map((classroom_id) => ({ staff_id: userId, classroom_id }))))
  }
  async removeStaff(userId: string) { ok(await this.db.from('staff_members').delete().eq('user_id', userId)) }
}
