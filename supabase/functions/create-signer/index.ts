// Edge Function: an admin creates a signer login (email + temporary password).
// Runs server-side. The service-role key is the platform-provided secret (SUPABASE_SERVICE_ROLE_KEY);
// it is never in the browser or in this repository. The caller must be signed in AND listed in public.admins.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const url = Deno.env.get('SUPABASE_URL')!
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: who, error: whoErr } = await caller.auth.getUser()
  if (whoErr || !who.user) return json(401, { error: 'not_signed_in' })
  const { data: adminRow } = await caller.from('admins').select('user_id').eq('user_id', who.user.id).maybeSingle()
  if (!adminRow) return json(403, { error: 'admins_only' })

  let body: { email?: string; password?: string; displayName?: string }
  try { body = await req.json() } catch { return json(400, { error: 'bad_json' }) }
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const displayName = String(body.displayName ?? '').trim().slice(0, 80)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'bad_email' })
  if (password.length < 8) return json(400, { error: 'weak_password', message: 'Use at least 8 characters.' })

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: displayName ? { display_name: displayName } : {},
  })
  if (createErr || !created.user) return json(409, { error: 'create_failed', message: createErr?.message ?? 'Could not create the account.' })

  const { error: rowErr } = await admin.from('signer_accounts').insert({
    user_id: created.user.id, email, display_name: displayName || null, created_by: who.user.id,
  })
  if (rowErr) {
    await admin.auth.admin.deleteUser(created.user.id) // do not leave a login without a signer role
    return json(500, { error: 'role_failed', message: rowErr.message })
  }
  return json(200, { userId: created.user.id, email })
})
