import { getStore, uid } from '../storage/store'
import type { Classroom, RosterStudent } from '../classroom/types'
import { canOpenStaff, normInviteCode, INVITE_RE, sessionActualEnd, sessionStart, sessionTimesError, staffScope, studentKey, summarizeWork, todayDateKey, visibleStudents } from './work'
import type { DailyWorkLog, Invite, MyRoles, ParentLink, ParentShareCode, Review, ReviewStatus, StaffConnection, SessionTimes, StaffMember, StaffRole, StudentLinkCode, StudentRef, StudentWork, WorkRow } from './types'
import { cutoffAt, defaultBiiSessionTimes, pastBiiCutoff, readBiiCutoff } from './biiCutoff'

export interface RolesBackend {
  readonly mode: 'demo' | 'supabase'
  myRoles(): Promise<MyRoles>
  // staff
  staffClassrooms(): Promise<{ id: string; name: string }[]>
  /** Consented students in this staff member's classes plus students connected via parent share codes (empty for non-staff). */
  staffRoster(): Promise<StudentRef[]>
  studentWork(s: StudentRef): Promise<StudentWork>
  markReviewed(s: StudentRef, status: ReviewStatus): Promise<void>
  createInvite(s: StudentRef): Promise<Invite>
  listInvites(s: StudentRef): Promise<Invite[]>
  /** Teacher-created invites and parent share codes for this student, for the roster and BII hand-off. */
  listStudentLinkCodes(s: StudentRef): Promise<StudentLinkCode[]>
  linkedParentCount(s: StudentRef): Promise<number>
  // parent (read-only view of linked children)
  redeemInvite(code: string): Promise<ParentLink>
  myLinks(): Promise<ParentLink[]>
  unlink(l: Pick<StudentRef, 'ownerId' | 'childId'>): Promise<void>
  // parent-generated share codes (parent -> teacher & BII) + daily staff work log
  createParentShareCode(child: Pick<StudentRef, 'ownerId' | 'childId' | 'displayName'>): Promise<ParentShareCode>
  listParentShareCodes(): Promise<ParentShareCode[]>
  revokeParentShareCode(code: string): Promise<void>
  /** Connect with a parent code and start a timed session (defaults: now → +1 hour). Hands off any other active BII session on that student. */
  connectWithParentCode(code: string, workDate?: string, times?: SessionTimes): Promise<StaffConnection>
  /** Start a new timed session with a student already on this staff member's roster. */
  recordDailyWorkLog(s: Pick<StudentRef, 'ownerId' | 'childId'>, workDate?: string, times?: SessionTimes): Promise<DailyWorkLog>
  /** End my own session now ("End session now" / "Sign out / Hand off" with an optional note). */
  endDailyWorkSession(sessionId: string, note?: string): Promise<DailyWorkLog>
  /** Teacher remote sign-out of an active BII session. Never signs out a teacher or parent. */
  signOutBiiSession(sessionId: string, note?: string): Promise<DailyWorkLog>
  /** End active BII sessions after the after-school cutoff. Parent and teacher sessions stay signed in. */
  applyBiiDailyCutoff(now?: number, cutoff?: string): Promise<number>
  listDailyWorkLogs(s: Pick<StudentRef, 'ownerId' | 'childId'>): Promise<DailyWorkLog[]>
  // admin
  listStaff(): Promise<StaffMember[]>
  addStaff(input: { email: string; displayName: string; role: StaffRole; allClasses: boolean; classroomIds: string[] }): Promise<void>
  updateStaff(userId: string, input: { role: StaffRole; allClasses: boolean; classroomIds: string[] }): Promise<void>
  removeStaff(userId: string): Promise<void>
}

const day = 86_400_000
export const INVITE_DAYS = 14
export const PARENT_CODE_ROOM_ID = '__parent_code__'
const makeCode = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
const BAD_CODE = "That link code is not valid or has expired. Ask your child's teacher for a new one."
/** A session still counts for this staff member until its actual end (scheduled end, or earlier sign-out / hand-off). */
const isSessionLive = (l: DailyWorkLog, now: number) => sessionActualEnd({ ...l, endedAt: l.endedAt ?? null }) > now

const BAD_PARENT_CODE = 'That parent share code is not valid or has expired. Ask the parent for a new one.'

/* ───────────────────────── Demo (this device only) ───────────────────────── */

interface LocalInvite extends Invite { createdBy: string; redeemedBy: string | null }
interface LocalLink extends ParentLink { parentUserId: string }
interface LocalShareCode extends ParentShareCode { parentUserId: string }
interface LocalStaffConnection extends StaffConnection { shareCode: string; connectedByParentId: string }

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
  private shareCodes() { return this.get<LocalShareCode[]>('roles:parent-share-codes', []) }
  private connections() { return this.get<LocalStaffConnection[]>('roles:staff-connections', []) }
  private dailyLogsAll() { return this.get<DailyWorkLog[]>('roles:daily-work-logs', []) }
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
  private async staffConnectedTo(me: string, s: Pick<StudentRef, 'ownerId' | 'childId'>) {
    return (await this.connections()).some((c) => c.staffUserId === me && c.ownerId === s.ownerId && c.childId === s.childId)
  }
  private async assertStaffSees(s: Pick<StudentRef, 'ownerId' | 'childId'>) {
    const me = this.me()
    const inClass = visibleStudents(await this.scope(), await this.students()).some((x) => x.parentId === s.ownerId && x.childId === s.childId)
    if (inClass) return
    if (await this.staffConnectedTo(me, s)) return
    throw new Error('This student is not in your classes.')
  }
  private async assertCanView(s: Pick<StudentRef, 'ownerId' | 'childId'>) {
    const me = this.me()
    if (s.ownerId === me) return
    if ((await this.links()).some((l) => l.parentUserId === me && l.ownerId === s.ownerId && l.childId === s.childId)) return
    if ((await this.shareCodes()).some((c) => c.parentUserId === me && c.ownerId === s.ownerId && c.childId === s.childId)) return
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
    await this.closeBiiAfterCutoff()
    const me = this.me()
    const rooms = await this.rooms()
    const fromClass: StudentRef[] = visibleStudents(await this.scope(), await this.students()).map((s) => ({
      ownerId: s.parentId, childId: s.childId, displayName: s.displayName,
      classroomId: s.classroomId, classroomName: rooms.find((r) => r.id === s.classroomId)?.name,
    }))
    const seen = new Set(fromClass.map(studentKey))
    const now = this.now()
    const activeKeys = new Set((await this.dailyLogsAll()).filter((l) => l.staffUserId === me && isSessionLive(l, now)).map(studentKey))
    const fromCodes: StudentRef[] = (await this.connections())
      .filter((c) => c.staffUserId === me && !seen.has(studentKey(c)) && activeKeys.has(studentKey(c)))
      .map((c) => ({
        ownerId: c.ownerId, childId: c.childId, displayName: c.displayName,
        classroomId: PARENT_CODE_ROOM_ID, classroomName: 'Parent code',
        connectionSource: 'parent-code',
      }))
    return [...fromClass, ...fromCodes]
  }
  async studentWork(s: StudentRef) {
    await this.closeBiiAfterCutoff()
    await this.assertCanView(s)
    const store = getStore()
    const keys = [
      ...(await store.keys(`tracing:${s.childId}:`)), `lessons:progress:${s.childId}`,
      ...(await store.keys('confusion:')), ...(await store.keys('lessons:week:')),
    ]
    const rows: WorkRow[] = await Promise.all(keys.map(async (key) => ({ key, value: await store.get(key) })))
    const logs = (await this.dailyLogsAll()).filter((l) => l.ownerId === s.ownerId && l.childId === s.childId)
    return summarizeWork(s.childId, rows.filter((r) => r.value != null), await this.reviews(s), logs)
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
  async listStudentLinkCodes(s: StudentRef): Promise<StudentLinkCode[]> {
    await this.assertStaffSees(s)
    const now = this.now()
    const invites = (await this.invites())
      .filter((i) => i.ownerId === s.ownerId && i.childId === s.childId && !i.redeemedAt && i.expiresAt > now)
      .map((i) => ({ code: i.code, source: 'teacher' as const, displayName: i.displayName, expiresAt: i.expiresAt }))
    const shares = (await this.shareCodes())
      .filter((c) => c.ownerId === s.ownerId && c.childId === s.childId && !c.revokedAt && c.expiresAt > now)
      .map((c) => ({ code: c.code, source: 'parent' as const, displayName: c.displayName, expiresAt: c.expiresAt }))
    return [...shares, ...invites]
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

  async createParentShareCode(child: Pick<StudentRef, 'ownerId' | 'childId' | 'displayName'>): Promise<ParentShareCode> {
    const me = this.me()
    const name = child.displayName.trim().slice(0, 40)
    if (!name) throw new Error('Enter your child’s name first.')
    const linked = (await this.links()).some((l) => l.parentUserId === me && l.ownerId === child.ownerId && l.childId === child.childId)
    if (child.ownerId !== me && !linked) throw new Error('You can only create a share code for your own or linked child.')
    const now = this.now()
    const sc: LocalShareCode = {
      code: makeCode(),
      parentUserId: me,
      ownerId: child.ownerId,
      childId: child.childId,
      displayName: name,
      createdAt: now,
      expiresAt: now + INVITE_DAYS * day,
      revokedAt: null,
    }
    await getStore().set('roles:parent-share-codes', [sc, ...(await this.shareCodes())])
    return stripShare(sc)
  }
  async listParentShareCodes(): Promise<ParentShareCode[]> {
    const me = this.userId(); if (!me) return []
    return (await this.shareCodes())
      .filter((c) => c.parentUserId === me || c.ownerId === me)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(stripShare)
  }
  async revokeParentShareCode(code: string): Promise<void> {
    const me = this.me()
    const c = normInviteCode(code)
    const all = await this.shareCodes()
    await getStore().set('roles:parent-share-codes', all.map((x) =>
      x.code === c && (x.parentUserId === me || x.ownerId === me || this.demoIsAdmin)
        ? { ...x, revokedAt: this.now() }
        : x,
    ))
  }
  private times(times?: SessionTimes, role?: StaffRole): SessionTimes {
    const now = this.now()
    const t = times ?? (role === 'bii' ? defaultBiiSessionTimes(now) : { startAt: now, endAt: now + 3_600_000 })
    const err = sessionTimesError(t, now)
    if (err) throw new Error(err)
    return t
  }
  /** Close BII sessions that are still active after the after-school cutoff. Teacher and parent sessions are left alone. */
  private async closeBiiAfterCutoff(now = this.now(), cutoff = readBiiCutoff()) {
    if (!pastBiiCutoff(now, cutoff)) return 0
    const at = cutoffAt(now, cutoff)
    const all = await this.dailyLogsAll()
    let n = 0
    const next = all.map((l) => {
      if (l.staffRole !== 'bii' || l.endedAt != null) return l
      if (!(sessionActualEnd(l) > now && sessionStart(l) < at)) return l
      n++
      return { ...l, endedAt: Math.max(at, sessionStart(l)), endReason: 'cutoff' as const, endNote: l.endNote ?? 'Signed out at the after-school cutoff', lastActiveAt: Math.max(l.lastActiveAt, at) }
    })
    if (n) await getStore().set('roles:daily-work-logs', next)
    return n
  }
  /** Close active sessions on this student when a new one starts (hand-off from another BII, or replacing my own). */
  private async closeForHandoff(s: Pick<StudentRef, 'ownerId' | 'childId'>, staff: StaffMember, startAt: number) {
    const now = this.now()
    const at = Math.max(startAt, now)
    const name = staff.displayName.trim() || 'Bloom team'
    const all = await this.dailyLogsAll()
    await getStore().set('roles:daily-work-logs', all.map((l) => {
      if (l.ownerId !== s.ownerId || l.childId !== s.childId || l.endedAt != null) return l
      if (!(sessionActualEnd(l) > now && sessionStart(l) <= at)) return l
      const endedAt = Math.max(at, sessionStart(l))
      const mine = l.staffUserId === staff.userId
      return { ...l, endedAt, endReason: mine ? 'replaced' : 'handoff', endNote: mine ? l.endNote ?? null : `Handed off to ${name}`, lastActiveAt: Math.max(l.lastActiveAt, endedAt) }
    }))
  }
  private async startSession(s: Pick<StudentRef, 'ownerId' | 'childId'>, staff: StaffMember, workDate: string, t: SessionTimes): Promise<DailyWorkLog> {
    await this.closeForHandoff(s, staff, t.startAt)
    const now = this.now()
    const created: DailyWorkLog = {
      id: uid('dwl_'),
      ownerId: s.ownerId,
      childId: s.childId,
      workDate,
      staffUserId: staff.userId,
      staffDisplayName: staff.displayName.trim() || 'Bloom team',
      staffRole: staff.role,
      firstConnectedAt: now,
      lastActiveAt: now,
      sessionStartAt: t.startAt,
      sessionEndAt: t.endAt,
      endedAt: null,
      endReason: null,
      endNote: null,
    }
    await getStore().set('roles:daily-work-logs', [created, ...(await this.dailyLogsAll())])
    return created
  }
  async connectWithParentCode(code: string, workDate = todayDateKey(this.now()), times?: SessionTimes): Promise<StaffConnection> {
    const me = this.me()
    const staff = await this.meAsStaff()
    if (!staff) throw new Error('Only staff, BII, or teacher accounts can connect with a parent code.')
    const c = normInviteCode(code)
    if (!INVITE_RE.test(c)) throw new Error(BAD_PARENT_CODE)
    const sc = (await this.shareCodes()).find((x) => x.code === c)
    if (!sc || sc.revokedAt || sc.expiresAt < this.now()) throw new Error(BAD_PARENT_CODE)
    await this.closeBiiAfterCutoff()
    const t = this.times(times, staff.role)
    const now = this.now()
    const staffName = staff.displayName.trim() || 'Bloom team'
    const conn: LocalStaffConnection = {
      ownerId: sc.ownerId,
      childId: sc.childId,
      displayName: sc.displayName,
      classroomId: PARENT_CODE_ROOM_ID,
      classroomName: 'Parent code',
      connectionSource: 'parent-code',
      staffUserId: me,
      staffDisplayName: staffName,
      staffRole: staff.role,
      connectedAt: now,
      shareCode: sc.code,
      connectedByParentId: sc.parentUserId,
    }
    const existing = (await this.connections()).filter((x) => !(x.staffUserId === me && x.ownerId === sc.ownerId && x.childId === sc.childId))
    await getStore().set('roles:staff-connections', [conn, ...existing])
    await this.startSession(sc, staff, workDate, t)
    const { shareCode: _sc, connectedByParentId: _cp, ...pub } = conn; void _sc; void _cp
    return pub
  }
  async recordDailyWorkLog(s: Pick<StudentRef, 'ownerId' | 'childId'>, workDate = todayDateKey(this.now()), times?: SessionTimes): Promise<DailyWorkLog> {
    const staff = await this.meAsStaff()
    if (!staff) throw new Error('Only staff, BII, or teacher accounts can log work.')
    await this.assertStaffSees(s)
    await this.closeBiiAfterCutoff()
    return this.startSession(s, staff, workDate, this.times(times, staff.role))
  }
  async endDailyWorkSession(sessionId: string, note?: string): Promise<DailyWorkLog> {
    const me = this.me()
    const all = await this.dailyLogsAll()
    const idx = all.findIndex((l) => l.id === sessionId && l.staffUserId === me)
    if (idx < 0) throw new Error('That session was not found.')
    const now = this.now()
    const l = all[idx]
    const clean = note?.trim().slice(0, 200) || null
    const updated: DailyWorkLog = { ...l, endedAt: l.endedAt ?? Math.max(now, sessionStart(l)), endReason: l.endReason ?? 'manual', endNote: clean ?? l.endNote ?? null, lastActiveAt: now }
    const next = [...all]; next[idx] = updated
    await getStore().set('roles:daily-work-logs', next)
    return updated
  }
  async signOutBiiSession(sessionId: string, note?: string): Promise<DailyWorkLog> {
    const staff = await this.meAsStaff()
    const roles = await this.myRoles()
    if (!staff && !roles.isAdmin) throw new Error('Only a teacher or staff member can sign a BII out.')
    if (staff && staff.role === 'bii' && !roles.isAdmin) throw new Error('Only a teacher can remotely sign a BII out.')
    const all = await this.dailyLogsAll()
    const idx = all.findIndex((l) => l.id === sessionId)
    if (idx < 0) throw new Error('That session was not found.')
    const l = all[idx]
    if (l.staffRole !== 'bii') throw new Error('Only a BII session can be signed out this way.')
    await this.assertStaffSees(l)
    const now = this.now()
    const clean = note?.trim().slice(0, 200) || 'Signed out by the teacher'
    const updated: DailyWorkLog = { ...l, endedAt: l.endedAt ?? Math.max(now, sessionStart(l)), endReason: l.endReason ?? 'teacher', endNote: clean, lastActiveAt: now }
    const next = [...all]; next[idx] = updated
    await getStore().set('roles:daily-work-logs', next)
    return updated
  }
  async applyBiiDailyCutoff(now = this.now(), cutoff = readBiiCutoff()): Promise<number> {
    return this.closeBiiAfterCutoff(now, cutoff)
  }
  async listDailyWorkLogs(s: Pick<StudentRef, 'ownerId' | 'childId'>): Promise<DailyWorkLog[]> {
    await this.closeBiiAfterCutoff()
    await this.assertCanView(s)
    return (await this.dailyLogsAll())
      .filter((l) => l.ownerId === s.ownerId && l.childId === s.childId)
      .sort((a, b) => b.workDate.localeCompare(a.workDate) || b.lastActiveAt - a.lastActiveAt)
  }

  async listStaff() { this.assertAdmin(); return this.staffList() }
  async addStaff(input: { email: string; displayName: string; role: StaffRole; allClasses: boolean; classroomIds: string[] }) {
    this.assertAdmin()
    const email = input.email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter the staff member’s email.')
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
const stripShare = ({ parentUserId: _p, ...c }: LocalShareCode): ParentShareCode => { void _p; return c }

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
export interface RolesClient {
  from(table: string): RolesQuery<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc?(fn: string, params?: Record<string, unknown>): Res<any> // eslint-disable-line @typescript-eslint/no-explicit-any
}

const ok = <T,>(r: { data: T | null; error: { message: string; code?: string } | null }, badCodeMsg = BAD_CODE): T => {
  if (r.error) throw new Error(r.error.code === '22023' ? badCodeMsg : r.error.message)
  return r.data as T
}
// PostgREST LIKE: escape the LIKE wildcards inside a child id.
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

interface StaffRow { user_id: string; display_name: string | null; role: StaffRole; all_classes: boolean }
interface InviteRow { code: string; owner_id: string; child_id: string; display_name: string; expires_at: string; redeemed_at: string | null }
interface LinkRow { owner_id: string; child_id: string; display_name: string; created_at: string }
interface ShareCodeRow { code: string; owner_id: string; child_id: string; display_name: string; created_at: string; expires_at: string; revoked_at: string | null }
interface ConnectionRow { owner_id: string; child_id: string; display_name: string; staff_user_id: string; staff_display_name: string; staff_role: StaffRole; connected_at: string }
interface DailyLogRow { id: string; owner_id: string; child_id: string; work_date: string; staff_user_id: string; staff_display_name: string; staff_role: StaffRole; first_connected_at: string; last_active_at: string; session_start_at?: string | null; session_end_at?: string | null; ended_at?: string | null; end_reason?: DailyWorkLog['endReason']; end_note?: string | null }

const toInvite = (r: InviteRow): Invite => ({ code: r.code, ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name, expiresAt: Date.parse(r.expires_at), redeemedAt: r.redeemed_at ? Date.parse(r.redeemed_at) : null })
const toLink = (r: LinkRow): ParentLink => ({ ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name, linkedAt: Date.parse(r.created_at) })
const toShareCode = (r: ShareCodeRow): ParentShareCode => ({ code: r.code, ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name, createdAt: Date.parse(r.created_at), expiresAt: Date.parse(r.expires_at), revokedAt: r.revoked_at ? Date.parse(r.revoked_at) : null })
const toConnection = (r: ConnectionRow): StaffConnection => ({
  ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name,
  classroomId: PARENT_CODE_ROOM_ID, classroomName: 'Parent code', connectionSource: 'parent-code',
  staffUserId: r.staff_user_id, staffDisplayName: r.staff_display_name, staffRole: r.staff_role,
  connectedAt: Date.parse(r.connected_at),
})
const LOG_COLS = 'id,owner_id,child_id,work_date,staff_user_id,staff_display_name,staff_role,first_connected_at,last_active_at,session_start_at,session_end_at,ended_at,end_reason,end_note'
const toDailyLog = (r: DailyLogRow): DailyWorkLog => ({
  id: r.id, ownerId: r.owner_id, childId: r.child_id, workDate: r.work_date,
  staffUserId: r.staff_user_id, staffDisplayName: r.staff_display_name, staffRole: r.staff_role,
  firstConnectedAt: Date.parse(r.first_connected_at), lastActiveAt: Date.parse(r.last_active_at),
  sessionStartAt: Date.parse(r.session_start_at ?? r.first_connected_at),
  sessionEndAt: r.session_end_at ? Date.parse(r.session_end_at) : Date.parse(r.first_connected_at) + 3_600_000,
  endedAt: r.ended_at ? Date.parse(r.ended_at) : null,
  endReason: r.end_reason ?? null,
  endNote: r.end_note ?? null,
})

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
    const me = this.me()
    const roles = await this.myRoles()
    if (!canOpenStaff(roles)) return []
    await this.applyBiiDailyCutoff().catch(() => 0)
    const [rooms, classRowsRes, connRowsRes] = await Promise.all([
      this.staffClassrooms(),
      this.db.from('classroom_students').select('classroom_id,child_id,parent_id,display_name').eq('parent_consent', true).order('display_name'),
      this.db.from('staff_student_connections').select('owner_id,child_id,display_name,connected_at').eq('staff_user_id', me).order('connected_at', { ascending: false }),
    ])
    // Classes this person teaches are in scope only if they are staff; RLS already returns just the scope.
    const scope = new Set(rooms.map((r) => r.id))
    const classRows = ok<{ classroom_id: string; child_id: string; parent_id: string; display_name: string }[] | null>(classRowsRes) ?? []
    const fromClass: StudentRef[] = classRows.filter((r) => scope.has(r.classroom_id)).map((r) => ({
      ownerId: r.parent_id, childId: r.child_id, displayName: r.display_name,
      classroomId: r.classroom_id, classroomName: rooms.find((x) => x.id === r.classroom_id)?.name,
    }))
    const seen = new Set(fromClass.map(studentKey))
    const connRows = ok<{ owner_id: string; child_id: string; display_name: string; connected_at: string }[] | null>(connRowsRes) ?? []
    // Parent-code students stay on this staff member's roster only while one of their sessions with that student is still running.
    const myLogs = connRows.length ? (ok<DailyLogRow[] | null>(
      await this.db.from('student_daily_work_logs').select(LOG_COLS).eq('staff_user_id', me),
    ) ?? []).map(toDailyLog) : []
    const nowMs = Date.now()
    const activeKeys = new Set(myLogs.filter((l) => isSessionLive(l, nowMs)).map(studentKey))
    const fromCodes: StudentRef[] = connRows
      .filter((r) => !seen.has(studentKey({ ownerId: r.owner_id, childId: r.child_id })) && activeKeys.has(studentKey({ ownerId: r.owner_id, childId: r.child_id })))
      .map((r) => ({
        ownerId: r.owner_id, childId: r.child_id, displayName: r.display_name,
        classroomId: PARENT_CODE_ROOM_ID, classroomName: 'Parent code',
        connectionSource: 'parent-code',
      }))
    return [...fromClass, ...fromCodes]
  }
  async studentWork(s: StudentRef) {
    await this.applyBiiDailyCutoff().catch(() => 0)
    const q = () => this.db.from('family_kv').select('key,value').eq('parent_id', s.ownerId).eq('deleted', false)
    const [tracing, progress, confusion, plans, reviews, logs] = await Promise.all([
      q().like('key', `tracing:${likeEsc(s.childId)}:%`),
      q().eq('key', `lessons:progress:${s.childId}`),
      q().like('key', 'confusion:%'),
      q().like('key', 'lessons:week:%'),
      this.db.from('student_reviews').select('id,status,reviewer_name,reviewed_at').eq('owner_id', s.ownerId).eq('child_id', s.childId).order('reviewed_at', { ascending: false }),
      this.db.from('student_daily_work_logs').select(LOG_COLS).eq('owner_id', s.ownerId).eq('child_id', s.childId).order('work_date', { ascending: false }).order('last_active_at', { ascending: false }),
    ])
    const rows = [tracing, progress, confusion, plans].flatMap((r) => ok<WorkRow[] | null>(r) ?? [])
    const rv = (ok<{ id: string; status: ReviewStatus; reviewer_name: string | null; reviewed_at: string }[] | null>(reviews) ?? [])
      .map((r) => ({ id: r.id, status: r.status, reviewerName: r.reviewer_name ?? 'Bloom team', at: Date.parse(r.reviewed_at) }))
    const dl = (ok<DailyLogRow[] | null>(logs) ?? []).map(toDailyLog)
    return summarizeWork(s.childId, rows, rv, dl)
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
  async listStudentLinkCodes(s: StudentRef): Promise<StudentLinkCode[]> {
    if (this.db.rpc) {
      const rows = ok<{ code: string; source: 'teacher' | 'parent'; display_name: string; expires_at: string }[] | null>(
        await this.db.rpc('list_student_link_codes', { p_owner_id: s.ownerId, p_child_id: s.childId }),
      ) ?? []
      return rows.map((r) => ({ code: r.code, source: r.source, displayName: r.display_name, expiresAt: Date.parse(r.expires_at) }))
    }
    const now = Date.now()
    return (await this.listInvites(s)).filter((i) => !i.redeemedAt && i.expiresAt > now)
      .map((i) => ({ code: i.code, source: 'teacher' as const, displayName: i.displayName, expiresAt: i.expiresAt }))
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

  async createParentShareCode(child: Pick<StudentRef, 'ownerId' | 'childId' | 'displayName'>): Promise<ParentShareCode> {
    this.me()
    const name = child.displayName.trim().slice(0, 40)
    if (!name) throw new Error('Enter your child’s name first.')
    return toShareCode(ok<ShareCodeRow>(
      await this.db.from('parent_share_codes')
        .insert({ owner_id: child.ownerId, child_id: child.childId, display_name: name })
        .select('code,owner_id,child_id,display_name,created_at,expires_at,revoked_at')
        .single(),
    ))
  }
  async listParentShareCodes(): Promise<ParentShareCode[]> {
    const me = this.userId(); if (!me) return []
    return (ok<ShareCodeRow[] | null>(
      await this.db.from('parent_share_codes')
        .select('code,owner_id,child_id,display_name,created_at,expires_at,revoked_at')
        .eq('parent_user_id', me)
        .order('created_at', { ascending: false }),
    ) ?? []).map(toShareCode)
  }
  async revokeParentShareCode(code: string): Promise<void> {
    this.me()
    ok(await this.db.from('parent_share_codes').update({ revoked_at: new Date().toISOString() }).eq('code', normInviteCode(code)))
  }
  private checkTimes(times?: SessionTimes) {
    if (!times) return
    const err = sessionTimesError(times)
    if (err) throw new Error(err)
  }
  private timeParams(times?: SessionTimes) {
    return times ? { p_session_start: new Date(times.startAt).toISOString(), p_session_end: new Date(times.endAt).toISOString() } : {}
  }
  async connectWithParentCode(code: string, workDate = todayDateKey(), times?: SessionTimes): Promise<StaffConnection> {
    this.me()
    const c = normInviteCode(code)
    if (!INVITE_RE.test(c)) throw new Error(BAD_PARENT_CODE)
    this.checkTimes(times)
    if (!this.db.rpc) throw new Error('Parent code connection requires Supabase RPC support.')
    const r = await this.db.rpc('connect_with_parent_code', { p_code: c, p_work_date: workDate, ...this.timeParams(times) })
    if (r.error?.code === '22007') throw new Error(r.error.message)
    const rows = ok<ConnectionRow[] | ConnectionRow>(r, BAD_PARENT_CODE)
    const row = Array.isArray(rows) ? rows[0] : rows
    if (!row) throw new Error(BAD_PARENT_CODE)
    return toConnection(row)
  }
  async recordDailyWorkLog(s: Pick<StudentRef, 'ownerId' | 'childId'>, workDate = todayDateKey(), times?: SessionTimes): Promise<DailyWorkLog> {
    this.me()
    this.checkTimes(times)
    if (!this.db.rpc) throw new Error('Daily work logging requires Supabase RPC support.')
    const r = await this.db.rpc('record_daily_work_log', { p_owner_id: s.ownerId, p_child_id: s.childId, p_work_date: workDate, ...this.timeParams(times) })
    if (r.error?.code === '22007') throw new Error(r.error.message)
    const rows = ok<DailyLogRow[] | DailyLogRow>(r)
    const row = Array.isArray(rows) ? rows[0] : rows
    if (!row) throw new Error('Could not record daily work log.')
    return toDailyLog(row)
  }
  async endDailyWorkSession(sessionId: string, note?: string): Promise<DailyWorkLog> {
    this.me()
    if (!this.db.rpc) throw new Error('Ending a session requires Supabase RPC support.')
    const rows = ok<DailyLogRow[] | DailyLogRow>(await this.db.rpc('end_daily_work_session', { p_session_id: sessionId, p_note: note?.trim() || null }))
    const row = Array.isArray(rows) ? rows[0] : rows
    if (!row) throw new Error('That session was not found.')
    return toDailyLog(row)
  }
  async signOutBiiSession(sessionId: string, note?: string): Promise<DailyWorkLog> {
    this.me()
    if (!this.db.rpc) throw new Error('Signing a BII out requires Supabase RPC support.')
    const rows = ok<DailyLogRow[] | DailyLogRow>(await this.db.rpc('sign_out_bii_session', { p_session_id: sessionId, p_note: note?.trim() || null }))
    const row = Array.isArray(rows) ? rows[0] : rows
    if (!row) throw new Error('That session was not found.')
    return toDailyLog(row)
  }
  async applyBiiDailyCutoff(_now?: number, cutoff = readBiiCutoff()): Promise<number> {
    this.me()
    if (!this.db.rpc) return 0
    const n = ok<number | null>(await this.db.rpc('apply_bii_daily_cutoff', { p_cutoff: cutoff }))
    return typeof n === 'number' ? n : 0
  }
  async listDailyWorkLogs(s: Pick<StudentRef, 'ownerId' | 'childId'>): Promise<DailyWorkLog[]> {
    await this.applyBiiDailyCutoff().catch(() => 0)
    return (ok<DailyLogRow[] | null>(
      await this.db.from('student_daily_work_logs')
        .select(LOG_COLS)
        .eq('owner_id', s.ownerId)
        .eq('child_id', s.childId)
        .order('work_date', { ascending: false })
        .order('last_active_at', { ascending: false }),
    ) ?? []).map(toDailyLog)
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
