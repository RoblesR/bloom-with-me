// Edge Function: contribute (or, with an unlock grant, replace) ONE sign clip without a Bloom login.
// Runs server side with the platform-provided service key (never in the browser or this repository).
// Whatever the caller sends, the clip is stored locked=true and verified=false, so it never plays for
// children until an admin reviews it. Anonymous callers cannot update or delete anything: the only
// overwrite path is a valid, single-use grant earned by redeeming an admin-issued unlock code.
import { createClient } from 'npm:@supabase/supabase-js@2'

const MAX_BYTES = 25 * 1024 * 1024
const TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const SIGN_LANGUAGES = ['ASL', 'LSM', 'CSL']
const IP_LIMIT = 5, IP_WINDOW = '1 hour', EMAIL_LIMIT = 8, EMAIL_WINDOW = '1 day'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (data: string | Uint8Array) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data))

/** mp4/mov have "ftyp" at byte 4; webm/mkv start with 1A 45 DF A3. */
function looksLikeVideo(head: Uint8Array) {
  const ftyp = head.length >= 8 && String.fromCharCode(...head.slice(4, 8)) === 'ftyp'
  const ebml = head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3
  return ftyp || ebml
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES + 200_000) return json(413, { error: 'too_big', message: 'That video is too big. Please keep it under 25 MB.' })

  let form: FormData
  try { form = await req.formData() } catch { return json(400, { error: 'bad_form' }) }
  const file = form.get('file')
  const gloss = String(form.get('gloss') ?? '').trim().toUpperCase()
  const signLanguage = String(form.get('signLanguage') ?? 'ASL').trim().toUpperCase()
  const name = String(form.get('name') ?? '').trim().slice(0, 80)
  const email = String(form.get('email') ?? '').trim().toLowerCase().slice(0, 254)
  const agreed = String(form.get('agreed') ?? '') === 'true'
  const grant = String(form.get('grant') ?? '').trim()

  if (!(file instanceof File)) return json(400, { error: 'no_file', message: 'Please choose a video.' })
  if (!/^(FS-[A-Z]|[A-Z0-9][A-Z0-9-]{0,39})$/.test(gloss)) return json(400, { error: 'bad_gloss' })
  if (!SIGN_LANGUAGES.includes(signLanguage)) return json(400, { error: 'bad_sign_language' })
  if (!name) return json(400, { error: 'name_required', message: 'Please enter your name.' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'email_required', message: 'Please enter a valid email so the Bloom admin can reach you.' })
  if (!agreed) return json(400, { error: 'agreement_required', message: 'Please tick the agreement box.' })
  if (file.size === 0 || file.size > MAX_BYTES) return json(413, { error: 'too_big', message: 'That video is too big. Please keep it under 25 MB.' })
  if (!TYPES.includes(file.type)) return json(415, { error: 'bad_type', message: 'Please use an MP4, MOV or WebM video.' })
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikeVideo(bytes.slice(0, 12))) return json(415, { error: 'bad_type', message: 'That file does not look like a video. Please use an MP4, MOV or WebM video.' })

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const pepper = await sha256(`pepper|${serviceKey}`)
  const ip = (req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? 'unknown').split(',')[0].trim()

  // Abuse limits: per IP and per email (only hashes are stored).
  const { data: allowed, error: rateErr } = await admin.rpc('clip_rate_hit', {
    p_kind: 'submit', p_ip_hash: await sha256(`${pepper}|ip|${ip}`), p_email_hash: await sha256(`${pepper}|email|${email}`),
    p_ip_limit: IP_LIMIT, p_email_limit: EMAIL_LIMIT, p_ip_window: IP_WINDOW, p_email_window: EMAIL_WINDOW,
  })
  if (rateErr) return json(500, { error: 'rate_check_failed' })
  if (!allowed) return json(429, { error: 'rate_limited', message: 'That is a lot of clips for now. Please try again later, or contact Ricardo at sr.rich52@gmail.com.' })

  const key = signLanguage === 'ASL' ? `clip:${gloss}` : `clip:${signLanguage}:${gloss}`
  const { data: existing } = await admin.from('org_kv').select('key,deleted').eq('key', key).maybeSingle()
  const replacing = !!existing && !existing.deleted
  if (replacing) {
    const ok = grant && (await admin.rpc('clip_grant_valid', { p_key: key, p_email: email, p_grant: grant, p_pepper: pepper })).data === true
    if (!ok) return json(409, { error: 'locked', message: 'This clip is locked. To change it, contact Ricardo at sr.rich52@gmail.com, or enter an unlock code if he sends you one.' })
  } else if (grant) {
    return json(403, { error: 'bad_grant' })
  }

  const path = `org/public/${await sha256(bytes)}`
  const up = await admin.storage.from('bloom-media').upload(path, bytes, { upsert: true, contentType: file.type })
  if (up.error && !/exists|duplicate/i.test(up.error.message)) return json(500, { error: 'upload_failed' })

  const now = new Date().toISOString()
  const value = {
    gloss, signLanguage, kind: gloss.startsWith('FS-') ? 'fingerspell' : 'word',
    signer: name, license: 'Contributor agreement (unverified until an admin reviews it)',
    source: replacing ? 'Replaced by contributor with an unlock code' : 'Anonymous contribution',
    verified: false, locked: true, uploadedAt: Date.now(),
    blob: { __blob: path, type: file.type },
  }
  const write = existing
    ? await admin.from('org_kv').update({ value, deleted: false, updated_at: now, updated_by: null }).eq('key', key)
    : await admin.from('org_kv').insert({ key, value, deleted: false, updated_at: now, updated_by: null })
  if (write.error) {
    if (write.error.code === '23505') return json(409, { error: 'locked', message: 'Someone just saved a clip for this word. To change it, contact Ricardo at sr.rich52@gmail.com.' })
    return json(500, { error: 'write_failed' })
  }
  if (replacing) await admin.rpc('clip_grant_consume', { p_key: key, p_email: email, p_grant: grant, p_pepper: pepper })
  await admin.from('clip_contributions').upsert(
    { key, contributor_name: name, contributor_email: email, user_id: null, via: 'anonymous', updated_at: now }, { onConflict: 'key' })
  return json(200, { ok: true, key, locked: true, verified: false })
})
