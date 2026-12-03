/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const DEFAULT_SITE_URL = 'https://bloom-with-me-blue.vercel.app'

export default defineConfig({
  plugins: [
    {
      name: 'default-public-site-url',
      // So og:url / og:image in index.html always get an absolute origin, even when .env is missing.
      config() {
        if (!process.env.VITE_PUBLIC_SITE_URL) process.env.VITE_PUBLIC_SITE_URL = DEFAULT_SITE_URL
      },
    },
    {
      name: 'build-env-check',
      // Temporary diagnostic: shows whether the Supabase env var NAMES reached the build (never the values).
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          const env = loadEnv(ctx.server ? 'development' : 'production', process.cwd(), 'VITE_')
          const has = (k: string) => (env[k] ?? process.env[k] ?? '').trim() ? 'yes' : 'no'
          const near = Object.keys(process.env).filter((k) => /supabase/i.test(k)).sort().join(', ') || 'none'
          const target = process.env.VERCEL_ENV ?? 'local'
          const text = `build check · VITE_SUPABASE_URL: ${has('VITE_SUPABASE_URL')} · VITE_SUPABASE_ANON_KEY: ${has('VITE_SUPABASE_ANON_KEY')} · target: ${target} · names seen: ${near}`
          const safe = text.replace(/[<>&"]/g, '')
          return html.replace('</body>', `<div id="build-env-check" data-text="${safe}" style="position:fixed;left:4px;bottom:4px;z-index:9999;font:11px/1.3 system-ui,sans-serif;background:rgba(255,255,255,.85);color:#333;padding:2px 6px;border-radius:6px;pointer-events:none;max-width:95vw">${safe}</div></body>`)
        },
      },
    },
    react(),
  ],
  build: { chunkSizeWarningLimit: 700 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
