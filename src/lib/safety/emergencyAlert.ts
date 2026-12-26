/**
 * Missing-child Emergency Alert: a per-parent secret code (4–8 letters/numbers) plus an optional
 * fingerprint (WebAuthn platform authenticator) bypass for when the parent forgets the code.
 *
 * Privacy: everything lives in localStorage on this device only, under
 * "bloom:emergency-alert:<parentId>". It is never synced to the cloud and never shared across
 * parent profiles. The code is stored only as a salted SHA-256 hash. For the fingerprint we store
 * only the credential ID; the biometric itself never leaves the device's hardware enclave.
 */

export const EMERGENCY_ALERT_KEY_PREFIX = 'bloom:emergency-alert:'
export const CODE_MIN = 4
export const CODE_MAX = 8

export const emergencyAlertKey = (parentId: string) => EMERGENCY_ALERT_KEY_PREFIX + parentId

interface StoredConfig {
  v: 1
  salt: string
  codeHash: string
  fingerprintCredentialId?: string
  fingerprintEnrolledAt?: number
}

/** What the UI may know about a parent's setup (never the hash or salt). */
export interface EmergencyAlertStatus {
  configured: boolean
  fingerprintEnrolled: boolean
}

export type Result = { ok: true } | { ok: false; error: string }

const CODE_RE = /^[A-Za-z0-9]+$/

/** Returns an error message, or null when the code is valid. */
export function validateEmergencyCode(code: string): string | null {
  const c = (code ?? '').trim()
  if (c.length < CODE_MIN || c.length > CODE_MAX) return 'Your code must be 4 to 8 characters long.'
  if (!CODE_RE.test(c)) return 'Use only letters and numbers (no spaces or symbols).'
  return null
}

function readConfig(parentId: string): StoredConfig | null {
  if (!parentId) return null
  try {
    const raw = localStorage.getItem(emergencyAlertKey(parentId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredConfig
    if (!parsed || typeof parsed.codeHash !== 'string' || typeof parsed.salt !== 'string') return null
    return parsed
  } catch { return null }
}

function writeConfig(parentId: string, cfg: StoredConfig | null) {
  if (!parentId) return
  try {
    if (cfg) localStorage.setItem(emergencyAlertKey(parentId), JSON.stringify(cfg))
    else localStorage.removeItem(emergencyAlertKey(parentId))
  } catch { /* storage unavailable: nothing persisted */ }
}

export function getEmergencyAlertStatus(parentId: string): EmergencyAlertStatus {
  const cfg = readConfig(parentId)
  return { configured: !!cfg, fingerprintEnrolled: !!cfg?.fingerprintCredentialId }
}

// ---------- hashing ----------

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n)
  const c = globalThis.crypto
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(out)
  else for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256)
  return out
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** Pure-JS SHA-256, used only when crypto.subtle is unavailable (e.g. insecure http or some test environments). */
export function sha256Fallback(message: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ])
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const len = message.length
  const bitLen = len * 8
  const paddedLen = Math.ceil((len + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(message)
  buf[len] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000))
  dv.setUint32(paddedLen - 4, bitLen >>> 0)
  const W = new Uint32Array(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3)
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10)
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = H
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      h = g; g = f; f = e; e = (d + t1) >>> 0
      d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0
  }
  const out = new Uint8Array(32)
  const odv = new DataView(out.buffer)
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, H[i])
  return out
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const subtle = globalThis.crypto?.subtle
  if (subtle && typeof subtle.digest === 'function') {
    try {
      const digest = await subtle.digest('SHA-256', bytes)
      return toHex(new Uint8Array(digest))
    } catch { /* fall through to the JS fallback */ }
  }
  return toHex(sha256Fallback(bytes))
}

const hashCode = (salt: string, code: string) => sha256Hex(salt + ':' + code.trim())

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// ---------- code ----------

/** Sets or updates this parent's code. Keeps an enrolled fingerprint. */
export async function setEmergencyCode(parentId: string, code: string): Promise<Result> {
  if (!parentId) return { ok: false, error: 'Sign in as a grown-up to set up the emergency alert.' }
  const err = validateEmergencyCode(code)
  if (err) return { ok: false, error: err }
  const salt = toHex(randomBytes(16))
  const codeHash = await hashCode(salt, code)
  const prev = readConfig(parentId)
  writeConfig(parentId, {
    v: 1, salt, codeHash,
    ...(prev?.fingerprintCredentialId ? { fingerprintCredentialId: prev.fingerprintCredentialId, fingerprintEnrolledAt: prev.fingerprintEnrolledAt } : {}),
  })
  return { ok: true }
}

export async function verifyEmergencyCode(parentId: string, code: string): Promise<boolean> {
  const cfg = readConfig(parentId)
  if (!cfg) return false
  const c = (code ?? '').trim()
  if (!c) return false
  return timingSafeEqual(await hashCode(cfg.salt, c), cfg.codeHash)
}

// ---------- fingerprint (WebAuthn) ----------

export function bytesToBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

type PKCStatic = { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> }

function publicKeyCredentialCtor(): PKCStatic | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { PublicKeyCredential?: PKCStatic }).PublicKeyCredential
}

/** True when this browser/device has a built-in fingerprint/face sensor usable with WebAuthn. */
export async function isPlatformBiometricAvailable(): Promise<boolean> {
  const PKC = publicKeyCredentialCtor()
  if (!PKC || typeof navigator === 'undefined' || !navigator.credentials) return false
  if (typeof PKC.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false
  try { return await PKC.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false }
}

const rpId = () => (typeof location !== 'undefined' ? location.hostname : undefined)

export async function enrollEmergencyFingerprint(parentId: string, parentLabel: string): Promise<Result> {
  if (!parentId) return { ok: false, error: 'Sign in as a grown-up to enroll a fingerprint.' }
  const cfg = readConfig(parentId)
  if (!cfg) return { ok: false, error: 'Set your 4–8 character code first, then enroll your fingerprint.' }
  if (!(await isPlatformBiometricAvailable())) return { ok: false, error: 'This browser or device does not support fingerprint sign-in.' }
  try {
    const label = parentLabel || 'Parent'
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32) as BufferSource,
        rp: { name: 'Bloom With Me', id: rpId() },
        user: { id: new TextEncoder().encode(parentId) as BufferSource, name: label, displayName: label },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null
    if (!cred || !cred.rawId) return { ok: false, error: 'Fingerprint enrollment was cancelled.' }
    const latest = readConfig(parentId)
    if (!latest) return { ok: false, error: 'Set your 4–8 character code first, then enroll your fingerprint.' }
    writeConfig(parentId, { ...latest, fingerprintCredentialId: bytesToBase64Url(new Uint8Array(cred.rawId)), fingerprintEnrolledAt: Date.now() })
    return { ok: true }
  } catch {
    return { ok: false, error: 'Fingerprint enrollment did not finish. You can try again.' }
  }
}

/** Asks for the enrolled finger. Resolves true only when the device verifies it. */
export async function verifyEmergencyFingerprint(parentId: string): Promise<boolean> {
  const cfg = readConfig(parentId)
  if (!cfg?.fingerprintCredentialId) return false
  if (typeof navigator === 'undefined' || !navigator.credentials || !publicKeyCredentialCtor()) return false
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32) as BufferSource,
        rpId: rpId(),
        allowCredentials: [{ id: base64UrlToBytes(cfg.fingerprintCredentialId) as BufferSource, type: 'public-key' }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    return !!assertion
  } catch { return false }
}

export function clearEmergencyFingerprint(parentId: string) {
  const cfg = readConfig(parentId)
  if (!cfg) return
  const { fingerprintCredentialId: _id, fingerprintEnrolledAt: _at, ...rest } = cfg
  writeConfig(parentId, rest)
}

/** Removes this parent's code and fingerprint from this device. */
export function resetEmergencyAlertConfig(parentId: string) {
  writeConfig(parentId, null)
}

// ---------- alert message ----------

export interface AlertDetails { childName: string; lastSeen: string; at: Date }

export function buildAlertMessage({ childName, lastSeen, at }: AlertDetails): string {
  const name = childName.trim() || 'my child'
  const time = at.toLocaleString()
  const lines = [
    'MISSING CHILD ALERT',
    'Child: ' + name,
    'Reported: ' + time,
  ]
  if (lastSeen.trim()) lines.push('Last seen / clothing: ' + lastSeen.trim())
  lines.push('If you see ' + name + ', please call 911.')
  return lines.join('\n')
}
