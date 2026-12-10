import { cleanSharedWord, sharedCardProblem, type SharedCard, type SharedCardFiles, type SharedCardInput, type SharedCardsBackend, type SharedCategory } from './sharedCards'

export const SHARED_BUCKET = 'bloom-shared'
interface Err { message: string; code?: string }
interface Res<T> { data: T | null; error: Err | null }
/* The slice of supabase-js this uses (kept loose so tests can fake it). */
export interface SharedClient {
  from(table: 'shared_cards'): {
    select(cols: string): { order(col: string): PromiseLike<Res<Row[]>> }
    upsert(row: Partial<Row>, opts: { onConflict: string }): { select(cols: string): { single(): PromiseLike<Res<Row>> } }
    update(row: Partial<Row>): { eq(col: string, v: string): PromiseLike<Res<unknown>> }
    delete(): { eq(col: string, v: string): PromiseLike<Res<unknown>> }
  }
  storage: { from(bucket: string): {
    upload(path: string, body: Blob, opts: { upsert: boolean; contentType?: string }): PromiseLike<Res<unknown>>
    download(path: string): PromiseLike<Res<Blob>>
  } }
}
interface Row {
  id: string; word: string; es: string | null; definition: string | null; category: SharedCategory
  photo_path: string | null; animation_path: string | null; animation_type: string | null
  sign_clip_path: string | null; sign_signer: string | null; sign_license: string | null; sign_verified: boolean
  published: boolean; updated_at: string
}
const toCard = (r: Row): SharedCard => ({
  id: r.id, word: r.word, es: r.es ?? undefined, definition: r.definition ?? '', category: r.category,
  photoPath: r.photo_path ?? undefined, animationPath: r.animation_path ?? undefined, animationType: r.animation_type ?? undefined,
  signClipPath: r.sign_clip_path ?? undefined, signSigner: r.sign_signer ?? undefined, signLicense: r.sign_license ?? undefined,
  signVerified: !!r.sign_verified, published: !!r.published, updatedAt: r.updated_at,
})
const fail = (e: Err | null, what: string) => { if (e) throw Object.assign(new Error(`${what}: ${e.message}`), { code: e.code }) }
const ext = (b: Blob) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' } as Record<string, string>)[b.type] ?? 'bin'

/** Supabase-backed library. RLS does the access control (only app_creators can write; signed-in users read published). */
export class SupabaseSharedCards implements SharedCardsBackend {
  private c: SharedClient
  constructor(client: SharedClient) { this.c = client }
  async list() {
    const { data, error } = await this.c.from('shared_cards').select('*').order('word')
    fail(error, 'Loading shared cards')
    return (data ?? []).map(toCard)
  }
  private async upload(word: string, kind: string, b: Blob) {
    const path = `cards/${word.toLowerCase().replace(/[^a-z]+/g, '-')}/${kind}-${Date.now()}.${ext(b)}`
    const { error } = await this.c.storage.from(SHARED_BUCKET).upload(path, b, { upsert: true, contentType: b.type || undefined })
    fail(error, `Uploading the ${kind}`)
    return path
  }
  async save(input: SharedCardInput, files: SharedCardFiles = {}) {
    const word = cleanSharedWord(input.word)
    const problem = sharedCardProblem(input, files)
    if (problem) throw new Error(problem)
    const row: Partial<Row> = {
      word, es: input.es?.trim() || null, definition: input.definition.trim(), category: input.category, published: input.published,
      sign_signer: input.signSigner?.trim() || null, sign_license: input.signLicense?.trim() || null, sign_verified: !!input.signVerified,
    }
    if (files.photo) row.photo_path = await this.upload(word, 'photo', files.photo)
    if (files.animation) { row.animation_path = await this.upload(word, 'animation', files.animation); row.animation_type = files.animation.type || null }
    if (files.signClip) row.sign_clip_path = await this.upload(word, 'sign', files.signClip)
    const { data, error } = await this.c.from('shared_cards').upsert(row, { onConflict: 'word' }).select('*').single()
    fail(error, 'Saving the shared card')
    return toCard(data!)
  }
  async setPublished(id: string, published: boolean) { const { error } = await this.c.from('shared_cards').update({ published }).eq('id', id); fail(error, 'Publishing') }
  async remove(id: string) { const { error } = await this.c.from('shared_cards').delete().eq('id', id); fail(error, 'Deleting') }
  async media(path: string) { const { data, error } = await this.c.storage.from(SHARED_BUCKET).download(path); return error ? null : data }
}
