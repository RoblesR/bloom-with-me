export interface CloudConfig { url: string; anonKey: string }

/** Reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Returns null (demo mode) if either is missing or still a placeholder. */
export function readConfig(env: Record<string, string | undefined>): CloudConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey || url.includes('YOUR-PROJECT-REF') || anonKey === 'your-anon-public-key') return null
  if (!/^https:\/\/.+/.test(url)) return null
  return { url: url.replace(/\/$/, ''), anonKey }
}
