import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canCache, isAuthOrPrivateUrl, SW_VERSION } from './cachePolicy'

const root = resolve(__dirname, '../../..')
const sw = readFileSync(resolve(root, 'public/sw.js'), 'utf8')
const manifest = JSON.parse(readFileSync(resolve(root, 'public/manifest.webmanifest'), 'utf8')) as {
  name: string; short_name: string; start_url: string; display: string
  background_color: string; theme_color: string
  icons: { src: string; sizes: string; type: string; purpose?: string }[]
}

describe('service worker cache policy', () => {
  const project = 'https://fhsrvnhrjgzysnuatlgi.supabase.co'
  it('never caches Supabase hosts, /auth/v1, or token-bearing URLs', () => {
    expect(isAuthOrPrivateUrl(`${project}/auth/v1/verify?token=abc&type=magiclink`)).toBe(true)
    expect(isAuthOrPrivateUrl(`${project}/auth/v1/token?grant_type=refresh_token`)).toBe(true)
    expect(isAuthOrPrivateUrl('https://example.com/login#access_token=xyz')).toBe(true)
    expect(isAuthOrPrivateUrl('https://example.com/?token_hash=abc&type=signup')).toBe(true)
    expect(isAuthOrPrivateUrl('https://xyz.supabase.in/rest/v1/children')).toBe(true)
    expect(canCache({ url: `${project}/auth/v1/user`, method: 'GET' })).toBe(false)
    expect(canCache({ url: `${project}/rest/v1/kv`, method: 'GET' })).toBe(false)
  })
  it('never caches non-GET or authorized requests; same-origin static GETs are allowed', () => {
    expect(canCache({ url: 'https://app.example/login', method: 'POST' })).toBe(false)
    expect(canCache({ url: 'https://app.example/assets/index-abc.js', method: 'GET', headers: { Authorization: 'Bearer x' } })).toBe(false)
    expect(canCache({ url: 'https://app.example/assets/index-abc.js', method: 'GET' })).toBe(true)
    expect(canCache({ url: 'https://app.example/', method: 'GET' })).toBe(true)
  })
  it('never caches Vercel Speed Insights or other /_vercel/ endpoints', () => {
    expect(isAuthOrPrivateUrl('https://app.example/_vercel/speed-insights/vitals')).toBe(true)
    expect(isAuthOrPrivateUrl('https://app.example/_vercel/insights')).toBe(true)
    expect(canCache({ url: 'https://app.example/_vercel/speed-insights/vitals', method: 'GET' })).toBe(false)
    expect(canCache({ url: 'https://app.example/assets/index-abc.js', method: 'GET' })).toBe(true)
  })
  it('public/sw.js uses the same version and the same deny rules (it cannot import this module)', () => {
    expect(sw).toContain(`VERSION = '${SW_VERSION}'`)
    expect(sw).toContain('supabase\\.(co|in)')
    expect(sw).toContain('/auth/v1')
    expect(sw).toContain('access_token')
    expect(sw).toContain('refresh_token')
    expect(sw).toContain("request.method !== 'GET'")
    expect(sw).toContain("headers.get('authorization')")
    expect(sw).toContain('/_vercel')
    expect(sw).not.toMatch(/caches\.match\(\s*event\.request\s*\)\.then/) // not a naive cache-first-everything
  })
})

describe('web app manifest and icons', () => {
  it('is valid JSON with a name, standalone display, and 192 + 512 + maskable icons', () => {
    expect(manifest.name).toBe('Bloom With Me')
    expect(manifest.short_name).toBe('Bloom')
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toBe('#1E4A32')
    expect(manifest.background_color).toBe('#F4EFE4')
    const sizes = new Set(manifest.icons.map((i) => i.sizes))
    expect(sizes.has('192x192')).toBe(true)
    expect(sizes.has('512x512')).toBe(true)
    expect(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true)
    for (const icon of manifest.icons) {
      const path = resolve(root, 'public', icon.src.replace(/^\//, '').split('?')[0])
      expect(readFileSync(path).length, path).toBeGreaterThan(1000)
    }
    expect(readFileSync(resolve(root, 'public/apple-touch-icon.png')).length).toBeGreaterThan(1000)
  })
})
