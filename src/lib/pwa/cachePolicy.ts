/**
 * What the service worker may cache. Keep this in lockstep with public/sw.js
 * (the SW file cannot import TypeScript). Tests check both.
 *
 * Never cache Supabase Auth (magic links, tokens, OTP verify) or any request
 * that carries credentials: a cached auth response could sign the wrong person
 * in, and a cached token is a credential sitting in Cache Storage.
 * Never cache Vercel endpoints such as Speed Insights or Analytics (/_vercel/*).
 */
export const SW_VERSION = 'bloom-pwa-v2'

const SUPABASE_HOST = /(^|\.)supabase\.(co|in)$/i
const AUTH_PATH = /\/auth\/v1(\/|$)/i
const AUTH_HINT = /access_token|refresh_token|token_hash|type=magiclink|type=signup|type=recovery|type=email/i
const VERCEL_PATH = /^\/_vercel(\/|$)/i

export function isAuthOrPrivateUrl(url: string): boolean {
  try {
    const u = new URL(url, 'https://example.invalid')
    if (SUPABASE_HOST.test(u.hostname)) return true
    if (AUTH_PATH.test(u.pathname)) return true
    if (AUTH_HINT.test(u.search) || AUTH_HINT.test(u.hash) || AUTH_HINT.test(u.href)) return true
    if (VERCEL_PATH.test(u.pathname)) return true
    return false
  } catch {
    return true
  }
}

export interface CacheableRequest {
  method?: string
  url: string
  headers?: { get(name: string): string | null } | Record<string, string | undefined>
}

function header(headers: CacheableRequest['headers'], name: string): string {
  if (!headers) return ''
  if (typeof (headers as { get?: unknown }).get === 'function') return (headers as { get(n: string): string | null }).get(name) ?? ''
  const rec = headers as Record<string, string | undefined>
  const hit = Object.keys(rec).find((k) => k.toLowerCase() === name.toLowerCase())
  return hit ? rec[hit] ?? '' : ''
}

/** GET same-origin (or static) requests that are safe to put in Cache Storage. */
export function canCache(req: CacheableRequest): boolean {
  if ((req.method ?? 'GET').toUpperCase() !== 'GET') return false
  if (header(req.headers, 'authorization') || header(req.headers, 'proxy-authorization')) return false
  if (isAuthOrPrivateUrl(req.url)) return false
  return true
}
