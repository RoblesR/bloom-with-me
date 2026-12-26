import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  base64UrlToBytes, bytesToBase64Url, clearEmergencyFingerprint, emergencyAlertKey, enrollEmergencyFingerprint,
  getEmergencyAlertStatus, isPlatformBiometricAvailable, resetEmergencyAlertConfig, setEmergencyCode, sha256Fallback,
  sha256Hex, validateEmergencyCode, verifyEmergencyCode, verifyEmergencyFingerprint,
} from './emergencyAlert'

const A = 'parent-a'
const B = 'parent-b'

beforeEach(() => { localStorage.clear() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const stored = (id: string) => localStorage.getItem(emergencyAlertKey(id))

describe('code validation', () => {
  it('rejects codes shorter than 4 or longer than 8 characters', async () => {
    expect(validateEmergencyCode('abc')).toMatch(/4 to 8/)
    expect(validateEmergencyCode('abcdefghi')).toMatch(/4 to 8/)
    expect(validateEmergencyCode('   ')).toMatch(/4 to 8/)
    expect((await setEmergencyCode(A, 'abc')).ok).toBe(false)
    expect((await setEmergencyCode(A, '123456789')).ok).toBe(false)
    expect(stored(A)).toBeNull()
  })

  it('rejects spaces inside and symbols', () => {
    expect(validateEmergencyCode('ab cd')).toMatch(/letters and numbers/)
    expect(validateEmergencyCode('ab!d')).toMatch(/letters and numbers/)
  })

  it('accepts 4 to 8 letters and/or numbers, trimmed', async () => {
    for (const c of ['1234', 'abcd', 'Ab12', 'abcd1234', '  bloom7  ']) expect(validateEmergencyCode(c)).toBeNull()
    expect((await setEmergencyCode(A, '  bloom7 ')).ok).toBe(true)
    expect(await verifyEmergencyCode(A, 'bloom7')).toBe(true)
  })
})

describe('hashing', () => {
  it('stores only a salted SHA-256 hash, never the plaintext code', async () => {
    await setEmergencyCode(A, 'Secret42')
    const raw = stored(A)!
    expect(raw).not.toContain('Secret42')
    const cfg = JSON.parse(raw)
    expect(cfg.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(cfg.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(cfg.codeHash).toBe(await sha256Hex(cfg.salt + ':Secret42'))
  })

  it('uses a different salt each time the code is saved', async () => {
    await setEmergencyCode(A, 'same1234')
    const h1 = JSON.parse(stored(A)!).codeHash
    await setEmergencyCode(A, 'same1234')
    expect(JSON.parse(stored(A)!).codeHash).not.toBe(h1)
  })

  it('fallback SHA-256 matches known digests and Web Crypto', async () => {
    const enc = new TextEncoder()
    const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
    expect(hex(sha256Fallback(enc.encode('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(hex(sha256Fallback(enc.encode('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(hex(sha256Fallback(enc.encode('The quick brown fox jumps over the lazy dog, and then some more text to cross a block boundary')))).toBe(
      await sha256Hex('The quick brown fox jumps over the lazy dog, and then some more text to cross a block boundary'))
  })

  it('works when crypto.subtle is unavailable', async () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) })
    expect((await setEmergencyCode(A, 'fallbk1')).ok).toBe(true)
    expect(await verifyEmergencyCode(A, 'fallbk1')).toBe(true)
    expect(await verifyEmergencyCode(A, 'fallbk2')).toBe(false)
  })

  it('verifies the right code and rejects the wrong one', async () => {
    await setEmergencyCode(A, 'Bloom99')
    expect(await verifyEmergencyCode(A, 'Bloom99')).toBe(true)
    expect(await verifyEmergencyCode(A, ' Bloom99 ')).toBe(true)
    expect(await verifyEmergencyCode(A, 'bloom99')).toBe(false)
    expect(await verifyEmergencyCode(A, 'wrong')).toBe(false)
    expect(await verifyEmergencyCode(A, '')).toBe(false)
    expect(await verifyEmergencyCode('nobody', 'Bloom99')).toBe(false)
  })

  it('updating the code replaces the old one and keeps the fingerprint', async () => {
    await setEmergencyCode(A, 'first123')
    const cfg = JSON.parse(stored(A)!)
    localStorage.setItem(emergencyAlertKey(A), JSON.stringify({ ...cfg, fingerprintCredentialId: 'AQID' }))
    await setEmergencyCode(A, 'second45')
    expect(await verifyEmergencyCode(A, 'first123')).toBe(false)
    expect(await verifyEmergencyCode(A, 'second45')).toBe(true)
    expect(getEmergencyAlertStatus(A).fingerprintEnrolled).toBe(true)
  })
})

describe('per-parent isolation', () => {
  it('keeps each parent code and fingerprint separate on the same device', async () => {
    await setEmergencyCode(A, 'aaaa1111')
    await setEmergencyCode(B, 'bbbb2222')
    const ca = JSON.parse(stored(A)!)
    localStorage.setItem(emergencyAlertKey(A), JSON.stringify({ ...ca, fingerprintCredentialId: 'QUFB' }))

    expect(await verifyEmergencyCode(A, 'aaaa1111')).toBe(true)
    expect(await verifyEmergencyCode(B, 'aaaa1111')).toBe(false)
    expect(await verifyEmergencyCode(A, 'bbbb2222')).toBe(false)
    expect(await verifyEmergencyCode(B, 'bbbb2222')).toBe(true)
    expect(getEmergencyAlertStatus(A)).toEqual({ configured: true, fingerprintEnrolled: true })
    expect(getEmergencyAlertStatus(B)).toEqual({ configured: true, fingerprintEnrolled: false })

    clearEmergencyFingerprint(A)
    expect(getEmergencyAlertStatus(A).fingerprintEnrolled).toBe(false)
    expect(await verifyEmergencyCode(A, 'aaaa1111')).toBe(true)

    resetEmergencyAlertConfig(A)
    expect(stored(A)).toBeNull()
    expect(getEmergencyAlertStatus(B).configured).toBe(true)
    expect(await verifyEmergencyCode(B, 'bbbb2222')).toBe(true)
  })

  it('uses the bloom:emergency-alert:<parentId> key', () => {
    expect(emergencyAlertKey(A)).toBe('bloom:emergency-alert:parent-a')
  })
})

describe('fingerprint enrollment and bypass', () => {
  const rawId = new Uint8Array([1, 2, 3, 250, 251, 252]).buffer

  function mockWebAuthn(opts: { available?: boolean; create?: unknown; get?: unknown } = {}) {
    const create = vi.fn(async () => (opts.create === undefined ? { rawId, type: 'public-key' } : opts.create))
    const get = vi.fn(async () => (opts.get === undefined ? { rawId, type: 'public-key' } : opts.get))
    vi.stubGlobal('PublicKeyCredential', { isUserVerifyingPlatformAuthenticatorAvailable: vi.fn(async () => opts.available ?? true) })
    Object.defineProperty(navigator, 'credentials', { value: { create, get }, configurable: true })
    return { create, get }
  }

  it('round-trips base64url', () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255, 62, 63])
    const s = bytesToBase64Url(bytes)
    expect(s).not.toMatch(/[+/=]/)
    expect(Array.from(base64UrlToBytes(s))).toEqual(Array.from(bytes))
  })

  it('detects platform authenticator availability', async () => {
    mockWebAuthn({ available: true })
    expect(await isPlatformBiometricAvailable()).toBe(true)
    mockWebAuthn({ available: false })
    expect(await isPlatformBiometricAvailable()).toBe(false)
    vi.stubGlobal('PublicKeyCredential', undefined)
    expect(await isPlatformBiometricAvailable()).toBe(false)
  })

  it('requires a code before enrolling', async () => {
    const { create } = mockWebAuthn()
    const res = await enrollEmergencyFingerprint(A, 'Parent A')
    expect(res.ok).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })

  it('enrolls with a platform authenticator and stores only the credential ID', async () => {
    const { create } = mockWebAuthn()
    await setEmergencyCode(A, 'code1234')
    const res = await enrollEmergencyFingerprint(A, 'Parent A')
    expect(res.ok).toBe(true)
    expect(create).toHaveBeenCalledTimes(1)
    const opts = (create.mock.calls[0] as unknown as [{ publicKey: PublicKeyCredentialCreationOptions }])[0].publicKey
    expect(opts.rp.name).toBe('Bloom With Me')
    expect(opts.authenticatorSelection).toMatchObject({ authenticatorAttachment: 'platform', userVerification: 'required' })
    expect(opts.pubKeyCredParams.map((p) => p.alg)).toEqual([-7, -257])
    expect(opts.timeout).toBe(60000)
    const cfg = JSON.parse(stored(A)!)
    expect(cfg.fingerprintCredentialId).toBe(bytesToBase64Url(new Uint8Array(rawId)))
    expect(getEmergencyAlertStatus(A).fingerprintEnrolled).toBe(true)
  })

  it('verifies the enrolled fingerprint as a bypass, scoped to the allowed credential', async () => {
    const { get } = mockWebAuthn()
    await setEmergencyCode(A, 'code1234')
    await enrollEmergencyFingerprint(A, 'Parent A')
    expect(await verifyEmergencyFingerprint(A)).toBe(true)
    const opts = (get.mock.calls[0] as unknown as [{ publicKey: PublicKeyCredentialRequestOptions }])[0].publicKey
    expect(opts.userVerification).toBe('required')
    expect(opts.allowCredentials).toHaveLength(1)
    expect(Array.from(new Uint8Array(opts.allowCredentials![0].id as ArrayBuffer))).toEqual(Array.from(new Uint8Array(rawId)))
  })

  it('fails the bypass when cancelled, not enrolled, or cleared', async () => {
    mockWebAuthn({ get: null })
    await setEmergencyCode(A, 'code1234')
    expect(await verifyEmergencyFingerprint(A)).toBe(false) // not enrolled
    await enrollEmergencyFingerprint(A, 'Parent A')
    expect(await verifyEmergencyFingerprint(A)).toBe(false) // cancelled
    mockWebAuthn()
    clearEmergencyFingerprint(A)
    expect(await verifyEmergencyFingerprint(A)).toBe(false)
    expect(await verifyEmergencyCode(A, 'code1234')).toBe(true)
  })

  it('does not let parent B use parent A fingerprint', async () => {
    const { get } = mockWebAuthn()
    await setEmergencyCode(A, 'code1234')
    await enrollEmergencyFingerprint(A, 'Parent A')
    await setEmergencyCode(B, 'other567')
    expect(await verifyEmergencyFingerprint(B)).toBe(false)
    expect(get).not.toHaveBeenCalled()
    expect(await verifyEmergencyFingerprint(A)).toBe(true)
  })

  it('reports unsupported devices without enrolling', async () => {
    mockWebAuthn({ available: false })
    await setEmergencyCode(A, 'code1234')
    const res = await enrollEmergencyFingerprint(A, 'Parent A')
    expect(res.ok).toBe(false)
    expect(getEmergencyAlertStatus(A).fingerprintEnrolled).toBe(false)
  })
})
