import { getStore, uid } from '../storage/store'
import { listTracing, summarizeTracing, type TracingEvent } from '../progress/tracing'
import { BUCKET, hashBlob } from '../cloud/supabaseStorage'
import { startOfWeek } from './log'
import type { ChildProgress, Classroom, Demonstration, JoinInput, Membership, NewDemonstration, RosterStudent } from './types'
import type { PictogramId } from '../board/concepts'

export interface ClassroomBackend {
  readonly mode: 'demo' | 'supabase'
  isTeacher(userId: string): Promise<boolean>
  listClassrooms(): Promise<Classroom[]>
  createClassroom(name: string): Promise<Classroom>
  /** Consented students only. */
  roster(classroomId: string): Promise<RosterStudent[]>
  photoUrl(s: RosterStudent): Promise<string | null>
  removeStudent(classroomId: string, childId: string): Promise<void>
  logDemo(d: NewDemonstration): Promise<Demonstration>
  listDemos(classroomId: string, since: number): Promise<Demonstration[]>
  childProgress(s: RosterStudent): Promise<ChildProgress>
  // parent side
  findClassroom(code: string): Promise<{ id: string; name: string } | null>
  join(input: JoinInput): Promise<void>
  memberships(): Promise<Membership[]>
  setConsent(classroomId: string, childId: string, consent: boolean): Promise<void>
  leave(classroomId: string, childId: string): Promise<void>
}

const normCode = (c: string) => c.trim().toUpperCase()
export const DUPLICATE_JOIN = 'This code was already added for this child'
const makeCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
const progressFrom = (events: TracingEvent[], demos: Demonstration[], now: number): ChildProgress => {
  const s = summarizeTracing(events)[0]
  return { lettersTraced: s?.letters ?? 0, wordsTraced: s?.words ?? 0, words: s?.distinctWords ?? [], demosThisWeek: demos.filter((d) => d.at >= startOfWeek(now)).length }
}

/**
 * Demo mode (no Supabase): everything on this device. The signed-in parent can also act as the
 * teacher so the flow can be tried end to end. Labeled as demo in the UI.
 */
export class LocalClassroom implements ClassroomBackend {
  readonly mode = 'demo' as const
  private readonly userId: () => string | null
  private readonly now: () => number
  constructor(userId: () => string | null, now: () => number = Date.now) { this.userId = userId; this.now = now }

  private async rooms() { return (await getStore().get<(Classroom & { teacherId: string })[]>('classroom:rooms')) ?? [] }
  private async students() { return (await getStore().get<RosterStudent[]>('classroom:students')) ?? [] }
  private async saveStudents(s: RosterStudent[]) { await getStore().set('classroom:students', s) }
  private me() { const u = this.userId(); if (!u) throw new Error('Sign in first.'); return u }

  async isTeacher(userId: string) { return !!userId }
  async listClassrooms() { const me = this.me(); return (await this.rooms()).filter((r) => r.teacherId === me).map(({ id, name, joinCode }) => ({ id, name, joinCode })) }
  async createClassroom(name: string) {
    const room = { id: uid('room_'), name: name.trim().slice(0, 80), joinCode: makeCode(), teacherId: this.me() }
    await getStore().set('classroom:rooms', [...(await this.rooms()), room])
    return { id: room.id, name: room.name, joinCode: room.joinCode }
  }
  async roster(classroomId: string) { return (await this.students()).filter((s) => s.classroomId === classroomId && s.parentConsent) }
  async photoUrl(s: RosterStudent) { return s.photo ? URL.createObjectURL(s.photo) : null }
  async removeStudent(classroomId: string, childId: string) {
    await this.saveStudents((await this.students()).filter((s) => !(s.classroomId === classroomId && s.childId === childId)))
  }
  async logDemo(d: NewDemonstration) {
    const ok = (await this.roster(d.classroomId)).some((s) => s.childId === d.childId)
    if (!ok) throw new Error('This student is not on the roster (no parent consent).')
    const demo: Demonstration = { ...d, items: d.items.slice(0, 50), id: uid('demo_'), at: d.at ?? this.now() }
    await getStore().set(`classroom:demo:${d.classroomId}:${demo.id}`, demo)
    return demo
  }
  async listDemos(classroomId: string, since: number) {
    const store = getStore()
    const keys = await store.keys(`classroom:demo:${classroomId}:`)
    const all = (await Promise.all(keys.map((k) => store.get<Demonstration>(k)))).filter(Boolean) as Demonstration[]
    const consented = new Set((await this.roster(classroomId)).map((s) => s.childId))
    return all.filter((d) => d.at >= since && consented.has(d.childId)).sort((a, b) => a.at - b.at)
  }
  async childProgress(s: RosterStudent) {
    const demos = (await this.listDemos(s.classroomId, startOfWeek(this.now()))).filter((d) => d.childId === s.childId)
    return progressFrom(await listTracing(s.childId), demos, this.now())
  }
  async findClassroom(code: string) { const r = (await this.rooms()).find((x) => x.joinCode === normCode(code)); return r ? { id: r.id, name: r.name } : null }
  async join(input: JoinInput) {
    if (!input.consent) throw new Error('Parent consent is required to add a child to a classroom.')
    const room = await this.findClassroom(input.code)
    if (!room) throw new Error('No classroom with that code.')
    if ((await this.students()).some((x) => x.classroomId === room.id && x.childId === input.childId)) throw new Error(DUPLICATE_JOIN)
    const s: RosterStudent = { classroomId: room.id, childId: input.childId, parentId: this.me(), displayName: input.displayName.trim().slice(0, 40), photo: input.photo ?? null, picturePassword: input.picturePassword ?? null, parentConsent: true }
    await this.saveStudents([...(await this.students()), s])
  }
  async memberships() {
    const me = this.me(); const rooms = await this.rooms()
    return (await this.students()).filter((s) => s.parentId === me).map((s) => ({ classroomId: s.classroomId, classroomName: rooms.find((r) => r.id === s.classroomId)?.name ?? 'Classroom', childId: s.childId, displayName: s.displayName, parentConsent: s.parentConsent, picturePassword: s.picturePassword }))
  }
  async setConsent(classroomId: string, childId: string, consent: boolean) {
    const me = this.me()
    await this.saveStudents((await this.students()).map((s) => (s.classroomId === classroomId && s.childId === childId && s.parentId === me ? { ...s, parentConsent: consent, photo: consent ? s.photo : null } : s)))
  }
  async leave(classroomId: string, childId: string) {
    const me = this.me()
    await this.saveStudents((await this.students()).filter((s) => !(s.classroomId === classroomId && s.childId === childId && s.parentId === me)))
  }
}

/* ───────────────────────── Supabase ───────────────────────── */

type Res<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>
interface Query<T = unknown> extends Res<T> {
  select(cols?: string): Query<T>
  insert(v: unknown): Query<T>
  upsert(v: unknown, o?: unknown): Query<T>
  update(v: unknown): Query<T>
  delete(): Query<T>
  eq(c: string, v: unknown): Query<T>
  gte(c: string, v: unknown): Query<T>
  like(c: string, v: string): Query<T>
  order(c: string, o?: unknown): Query<T>
  single(): Query<T>
  maybeSingle(): Query<T>
}
/** The slice of supabase-js used here (so tests can pass a fake). */
export interface ClassroomClient {
  from(table: string): Query<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args: Record<string, unknown>): Res<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  storage: { from(bucket: string): { upload(path: string, b: Blob, o?: unknown): Res<unknown>; download(path: string): Res<Blob>; remove(paths: string[]): Res<unknown> } }
}

const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data as T }

interface StudentRow { classroom_id: string; child_id: string; parent_id: string; display_name: string; photo_path: string | null; picture_password: string | null; parent_consent: boolean }
interface DemoRow { id: string; classroom_id: string; child_id: string; activity: Demonstration['activity']; items: string[]; outcome: Demonstration['outcome']; demonstrated_at: string }

const toStudent = (r: StudentRow): RosterStudent => ({ classroomId: r.classroom_id, childId: r.child_id, parentId: r.parent_id, displayName: r.display_name, photoPath: r.photo_path, picturePassword: (r.picture_password as PictogramId | null) ?? null, parentConsent: r.parent_consent })
const toDemo = (r: DemoRow): Demonstration => ({ id: r.id, classroomId: r.classroom_id, childId: r.child_id, activity: r.activity, items: r.items ?? [], outcome: r.outcome, at: Date.parse(r.demonstrated_at) })

export class SupabaseClassroom implements ClassroomBackend {
  readonly mode = 'supabase' as const
  private readonly db: ClassroomClient
  private readonly userId: () => string | null
  private readonly now: () => number
  constructor(db: ClassroomClient, userId: () => string | null, now: () => number = Date.now) { this.db = db; this.userId = userId; this.now = now }
  private me() { const u = this.userId(); if (!u) throw new Error('Sign in first.'); return u }

  async isTeacher(userId: string) { return !!ok(await this.db.from('teachers').select('user_id').eq('user_id', userId).maybeSingle()) }
  async listClassrooms() {
    const rows = ok<{ id: string; name: string; join_code: string }[]>(await this.db.from('classrooms').select('id,name,join_code').eq('teacher_id', this.me()).order('created_at'))
    return rows.map((r) => ({ id: r.id, name: r.name, joinCode: r.join_code }))
  }
  async createClassroom(name: string) {
    const r = ok<{ id: string; name: string; join_code: string }>(await this.db.from('classrooms').insert({ name: name.trim().slice(0, 80), teacher_id: this.me() }).select('id,name,join_code').single())
    return { id: r.id, name: r.name, joinCode: r.join_code }
  }
  async roster(classroomId: string) {
    const rows = ok<StudentRow[]>(await this.db.from('classroom_students').select('classroom_id,child_id,parent_id,display_name,photo_path,picture_password,parent_consent').eq('classroom_id', classroomId).eq('parent_consent', true))
    return rows.map(toStudent)
  }
  async photoUrl(s: RosterStudent) {
    if (!s.photoPath) return null
    const r = await this.db.storage.from(BUCKET).download(s.photoPath)
    return r.data ? URL.createObjectURL(r.data) : null
  }
  async removeStudent(classroomId: string, childId: string) { ok(await this.db.from('classroom_students').delete().eq('classroom_id', classroomId).eq('child_id', childId)) }
  async logDemo(d: NewDemonstration) {
    const row = ok<DemoRow>(await this.db.from('demonstrations').insert({
      classroom_id: d.classroomId, child_id: d.childId, teacher_id: this.me(), activity: d.activity, items: d.items.slice(0, 50), outcome: d.outcome,
      demonstrated_at: new Date(d.at ?? this.now()).toISOString(),
    }).select('id,classroom_id,child_id,activity,items,outcome,demonstrated_at').single())
    return toDemo(row)
  }
  async listDemos(classroomId: string, since: number) {
    const rows = ok<DemoRow[]>(await this.db.from('demonstrations').select('id,classroom_id,child_id,activity,items,outcome,demonstrated_at').eq('classroom_id', classroomId).gte('demonstrated_at', new Date(since).toISOString()).order('demonstrated_at'))
    return rows.map(toDemo)
  }
  async childProgress(s: RosterStudent) {
    const rows = ok<{ value: TracingEvent; deleted: boolean }[]>(await this.db.from('family_kv').select('value,deleted').eq('parent_id', s.parentId).like('key', `tracing:${s.childId.replace(/[%_\\]/g, '\\$&')}:%`))
    const events = rows.filter((r) => !r.deleted && r.value).map((r) => r.value)
    const demos = (await this.listDemos(s.classroomId, startOfWeek(this.now()))).filter((d) => d.childId === s.childId)
    return progressFrom(events, demos, this.now())
  }
  async findClassroom(code: string) {
    const rows = ok<{ id: string; name: string }[]>(await this.db.rpc('classroom_by_code', { p_code: normCode(code) }))
    return rows?.[0] ?? null
  }
  async join(input: JoinInput) {
    if (!input.consent) throw new Error('Parent consent is required to add a child to a classroom.')
    const room = await this.findClassroom(input.code)
    if (!room) throw new Error('No classroom with that code.')
    const me = this.me()
    const existing = ok<{ child_id: string } | null>(await this.db.from('classroom_students').select('child_id').eq('classroom_id', room.id).eq('child_id', input.childId).maybeSingle())
    if (existing) throw new Error(DUPLICATE_JOIN)
    await getStore().set(`classroom:name:${room.id}`, room.name)
    // Consent row first (storage policy requires it), then the photo, then point the row at it.
    ok(await this.db.from('classroom_students').insert({ classroom_id: room.id, child_id: input.childId, parent_id: me, display_name: input.displayName.trim().slice(0, 40), picture_password: input.picturePassword ?? null, parent_consent: true }))
    if (input.photo) {
      const ext = (input.photo.type.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5)
      const path = `classroom/${room.id}/${me}/${await hashBlob(input.photo)}.${ext}`
      ok(await this.db.storage.from(BUCKET).upload(path, input.photo, { upsert: true, contentType: input.photo.type }))
      ok(await this.db.from('classroom_students').update({ photo_path: path }).eq('classroom_id', room.id).eq('child_id', input.childId))
    }
  }
  async memberships() {
    const rows = ok<(StudentRow & { classrooms?: { name: string } | null })[]>(await this.db.from('classroom_students').select('classroom_id,child_id,parent_id,display_name,photo_path,picture_password,parent_consent').eq('parent_id', this.me()))
    const names = new Map<string, string>()
    return Promise.all(rows.map(async (r) => {
      // Parents can't list classrooms; the name comes from the join flow cache.
      const name = names.get(r.classroom_id) ?? (await getStore().get<string>(`classroom:name:${r.classroom_id}`)) ?? 'Classroom'
      names.set(r.classroom_id, name)
      return { classroomId: r.classroom_id, classroomName: name, childId: r.child_id, displayName: r.display_name, parentConsent: r.parent_consent, picturePassword: (r.picture_password as PictogramId | null) ?? null }
    }))
  }
  async setConsent(classroomId: string, childId: string, consent: boolean) {
    if (!consent) await this.removePhoto(classroomId, childId)
    ok(await this.db.from('classroom_students').update({ parent_consent: consent, ...(consent ? {} : { photo_path: null }) }).eq('classroom_id', classroomId).eq('child_id', childId).eq('parent_id', this.me()))
  }
  async leave(classroomId: string, childId: string) {
    await this.removePhoto(classroomId, childId)
    ok(await this.db.from('classroom_students').delete().eq('classroom_id', classroomId).eq('child_id', childId).eq('parent_id', this.me()))
  }
  private async removePhoto(classroomId: string, childId: string) {
    const row = ok<{ photo_path: string | null } | null>(await this.db.from('classroom_students').select('photo_path').eq('classroom_id', classroomId).eq('child_id', childId).maybeSingle())
    if (row?.photo_path) await this.db.storage.from(BUCKET).remove([row.photo_path])
  }
}
