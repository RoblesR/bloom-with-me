/* Bloom With Me service worker.
 * Policy is documented and tested in src/lib/pwa/cachePolicy.ts — keep them in lockstep.
 * Never cache Supabase (including Auth: magic links, tokens, /auth/v1).
 * Never cache Vercel endpoints such as Speed Insights or Analytics (/_vercel/*).
 */
const VERSION = 'bloom-pwa-v2'
const STATIC_CACHE = VERSION + '-static'
const SUPABASE_HOST = /(^|\.)supabase\.(co|in)$/i
const AUTH_PATH = /\/auth\/v1(\/|$)/i
const AUTH_HINT = /access_token|refresh_token|token_hash|type=magiclink|type=signup|type=recovery|type=email/i
const VERCEL_PATH = /^\/_vercel(\/|$)/i

function isAuthOrPrivateUrl(url) {
  try {
    const u = new URL(url, self.location.origin)
    if (SUPABASE_HOST.test(u.hostname)) return true
    if (AUTH_PATH.test(u.pathname)) return true
    if (AUTH_HINT.test(u.search) || AUTH_HINT.test(u.hash) || AUTH_HINT.test(u.href)) return true
    if (VERCEL_PATH.test(u.pathname)) return true
    return false
  } catch {
    return true
  }
}

function canCache(request) {
  if (request.method !== 'GET') return false
  if (request.headers.get('authorization') || request.headers.get('proxy-authorization')) return false
  if (isAuthOrPrivateUrl(request.url)) return false
  return true
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (!canCache(req)) return // let the browser handle it: never touch auth or non-GET
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Navigations (/, /login, /trace…): network first so a new deploy is seen immediately.
  // Fall back to the cached app shell only when the network fails (offline).
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req)
        const copy = fresh.clone()
        caches.open(STATIC_CACHE).then((c) => c.put('/', copy)).catch(() => {})
        return fresh
      } catch {
        return (await caches.match(req)) || (await caches.match('/')) || Response.error()
      }
    })())
    return
  }

  // Versioned /assets/* can be cached: Vite puts a content hash in the filename.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.open(STATIC_CACHE).then(async (cache) => {
      const hit = await cache.match(req)
      if (hit) return hit
      const fresh = await fetch(req)
      if (fresh.ok) cache.put(req, fresh.clone())
      return fresh
    }))
    return
  }
})
