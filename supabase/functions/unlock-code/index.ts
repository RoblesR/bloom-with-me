// Edge Function: one-time unlock codes for locked sign clips.
//   action "issue"  : admin only (must be a clip unlocker). Returns a random code ONCE; only a salted hash is kept.
//                     Nothing is emailed: the admin's phone opens a mailto: link and the admin presses Send.
//   action "redeem" : anyone. Checks hash, expiry, single use, matching clip and email, max 5 wrong tries.
//                     On success returns a short single-use replacement grant for that one clip.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O/1/I/L
function randomCode(len = 8) {
  const out: string[] = []
  const limit = 256 - (256 % ALPHABET.length)
  while (out.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) {
      if (b < limit && out.length < len) out.push(ALPHABET[b % ALPHABET.length])
    }
  }
  return out.join('')
}
const randomGrant = () => hex(crypto.getRandomValues(new Uint8Array(24)).buffer)
const keyFor = (gloss: string, signLanguage: string) => (signLanguage === 'ASL' ? `clip:${gloss}` : `clip:${signLanguage}:${gloss}`)

const REASONS: Record<string, { status: number; message: string }> = {
  wrong: { status: 400, message: 'That code did not match. Check it and try again.' },
  none: { status: 400, message: 'That code did not match, or it has expired. Ask Ricardo for a new one.' },
  expired: { status: 410, message: 'That code has expired. Ask Ricardo for a new one.' },
  used: { status: 410, message: 'That code was already used. Ask Ricardo for a new one.' },
  too_many: { status: 429, message: 'Too many tries. Ask Ricardo for a new code.' },
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  let body: { action?: string; gloss?: string; signLanguage?: string; email?: string; code?: string }
  try { body = await req.json() } catch { return json(400, { error: 'bad_json' }) }
  const gloss = String(body.gloss ?? '').trim().toUpperCase()
  const signLanguage = String(body.signLanguage ?? 'ASL').trim().toUpperCase()
  if (!/^(FS-[A-Z]|[A-Z0-9][A-Z0-9-]{0,39})$/.test(gloss) || !['ASL', 'LSM', 'CSL'].includes(signLanguage)) return json(400, { error: 'bad_clip' })
  const key = keyFor(gloss, signLanguage)

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const pepper = await sha256(`pepper|${serviceKey}`)

  if (body.action === 'issue') {
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
    })
    const { data: who, error: whoErr } = await caller.auth.getUser()
    if (whoErr || !who.user) return json(401, { error: 'not_signed_in', message: 'Your sign-in expired, please sign in again.' })
    const { data: row } = await caller.from('admins').select('clip_unlocker').eq('user_id', who.user.id).maybeSingle()
    if (!row || !row.clip_unlocker) return json(403, { error: 'admins_only', message: 'Only the Bloom admin can send unlock codes.' })
    let email = String(body.email ?? '').trim().toLowerCase()
    if (!email) {
      const { data: c } = await caller.from('clip_contributions').select('contributor_email').eq('key', key).maybeSingle()
      email = String(c?.contributor_email ?? '')
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'email_needed', message: 'Type the contributor\'s email address first.' })
    const code = randomCode(8)
    const { data: expiresAt, error } = await admin.rpc('clip_code_issue', { p_key: key, p_email: email, p_code: code, p_pepper: pepper, p_issuer: who.user.id })
    if (error) return json(error.message.includes('no_such_clip') ? 404 : 400, { error: 'issue_failed', message: error.message.includes('no_such_clip') ? 'There is no saved clip for that word yet.' : 'Could not make a code.' })
    return json(200, { code, email, expiresAt })
  }

  if (body.action === 'redeem') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const code = String(body.code ?? '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || code.length < 6 || code.length > 12) return json(400, { error: 'wrong', message: REASONS.wrong.message })
    const ip = (req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? 'unknown').split(',')[0].trim()
    const { data: allowed } = await admin.rpc('clip_rate_hit', {
      p_kind: 'redeem', p_ip_hash: await sha256(`${pepper}|ip|${ip}`), p_email_hash: null,
      p_ip_limit: 20, p_email_limit: 0, p_ip_window: '1 hour', p_email_window: '1 hour',
    })
    if (allowed !== true) return json(429, { error: 'too_many', message: REASONS.too_many.message })
    const grant = randomGrant()
    const { data, error } = await admin.rpc('clip_code_redeem', { p_key: key, p_email: email, p_code: code, p_pepper: pepper, p_grant: grant })
    if (error) return json(500, { error: 'redeem_failed' })
    const r = data as { ok: boolean; reason?: string; attempts_left?: number }
    if (!r.ok) {
      const info = REASONS[r.reason ?? 'wrong'] ?? REASONS.wrong
      return json(info.status, { error: r.reason ?? 'wrong', message: info.message, attemptsLeft: r.attempts_left ?? 0 })
    }
    return json(200, { ok: true, grant, email, gloss, signLanguage })
  }
  return json(400, { error: 'bad_action' })
})
