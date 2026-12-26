/** Ready-to-send Bloom emails for classroom join codes and parent/teacher share codes. */

export interface BloomEmail {
  to: string
  subject: string
  body: string
}

export const EMAIL_RE = /^\S+@\S+\.\S+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim().toLowerCase())
}

export function siteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return 'https://bloom-with-me-blue.vercel.app'
}

/** Opens the device mail app with a prefilled Bloom message. */
export function mailtoHref(email: BloomEmail): string {
  const to = encodeURIComponent(email.to.trim())
  return `mailto:${to}?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`
}

/** Custom SMTP hook URL, when the school has configured one (`VITE_BLOOM_SMTP_HOOK`). */
export function smtpHookUrl(env: Record<string, string | undefined> = import.meta.env as Record<string, string | undefined>): string | null {
  const url = env.VITE_BLOOM_SMTP_HOOK?.trim()
  if (!url || url.includes('YOUR-') || !/^https:\/\/.+/.test(url)) return null
  return url
}

export function classroomJoinEmail(opts: { to: string; className: string; joinCode: string; teacherName?: string }): BloomEmail {
  const origin = siteOrigin()
  const who = opts.teacherName?.trim() || 'Your child\'s teacher'
  return {
    to: opts.to.trim(),
    subject: `Bloom With Me classroom join code for ${opts.className}`,
    body: [
      `Hi,`,
      ``,
      `${who} uses Bloom With Me in ${opts.className}. Here is the classroom join code: ${opts.joinCode}`,
      ``,
      `To add your child:`,
      `1. Sign in at ${origin}/login`,
      `2. Open Children`,
      `3. Under Classroom, enter join code ${opts.joinCode} and give consent`,
      ``,
      `Bloom With Me is a calm sign-language and communication app for kids. Only children whose parent consented appear on the class roster.`,
    ].join('\n'),
  }
}

export function parentLinkCodeEmail(opts: { to: string; childName: string; code: string }): BloomEmail {
  const origin = siteOrigin()
  return {
    to: opts.to.trim(),
    subject: `Bloom With Me link code for ${opts.childName}`,
    body: [
      `Hi,`,
      ``,
      `Here is ${opts.childName}'s Bloom With Me parent link code: ${opts.code}`,
      ``,
      `Sign in at ${origin}/login, open My child's progress, and enter this code. You will see only ${opts.childName}'s work, read-only.`,
      `The code works once and expires after 14 days.`,
      ``,
      `Bloom With Me — Sign, speak, and see it together.`,
    ].join('\n'),
  }
}

export function parentShareCodeEmail(opts: { to: string; childName: string; code: string }): BloomEmail {
  const origin = siteOrigin()
  return {
    to: opts.to.trim(),
    subject: `Bloom With Me share code for ${opts.childName}`,
    body: [
      `Hi,`,
      ``,
      `Here is ${opts.childName}'s Bloom With Me share code: ${opts.code}`,
      ``,
      `Sign in to your teacher or BII account at ${origin}/staff and enter this code under "Connect to a student with a parent code" to work with ${opts.childName}.`,
      `A teacher and one or more BIIs can use the same code under their own accounts.`,
      ``,
      `Bloom With Me — Sign, speak, and see it together.`,
    ].join('\n'),
  }
}

/**
 * Send through Custom SMTP when `VITE_BLOOM_SMTP_HOOK` is set; otherwise return `mailto` so the UI can open the mail app.
 * The hook receives JSON `{ to, subject, body }` and should send with the school's SMTP settings.
 */
export async function sendBloomEmail(email: BloomEmail, fetchImpl: typeof fetch = fetch): Promise<'smtp' | 'mailto'> {
  if (!isValidEmail(email.to)) throw new Error('Enter a valid email address.')
  const hook = smtpHookUrl()
  if (!hook) return 'mailto'
  const res = await fetchImpl(hook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: email.to.trim(), subject: email.subject, body: email.body }),
  })
  if (!res.ok) throw new Error('Could not send the email through the school mail service. Try Email in your mail app instead.')
  return 'smtp'
}
