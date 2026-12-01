/** Register the service worker in production only (the Vite preview and `npm run dev` stay unsw'd). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD) return
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* registration is best-effort */ })
  })
}
