/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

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
    react(),
  ],
  build: { chunkSizeWarningLimit: 700 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
