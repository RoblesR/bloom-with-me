import { describe, expect, it, vi } from 'vitest'
import { classroomJoinEmail, isValidEmail, mailtoHref, parentLinkCodeEmail, parentShareCodeEmail, sendBloomEmail, smtpHookUrl } from './bloomEmail'

describe('Bloom code emails', () => {
  it('builds classroom, parent-link, and parent-share messages with Bloom context', () => {
    const join = classroomJoinEmail({ to: 'Pat@Home.org', className: 'Room 4', joinCode: 'K7Q2MX', teacherName: 'Ms. Rivera' })
    expect(join.subject).toMatch(/Room 4/)
    expect(join.body).toMatch(/K7Q2MX/)
    expect(join.body).toMatch(/Children/)
    expect(join.body).toMatch(/Bloom With Me/)

    const link = parentLinkCodeEmail({ to: 'pat@home.org', childName: 'Jayden', code: 'ABCD2345' })
    expect(link.body).toMatch(/ABCD2345/)
    expect(link.body).toMatch(/My child's progress/)

    const share = parentShareCodeEmail({ to: 'teacher@school.org', childName: 'Jayden', code: 'WXYZ6789' })
    expect(share.body).toMatch(/WXYZ6789/)
    expect(share.body).toMatch(/Connect to a student with a parent code/)
  })

  it('builds a mailto fallback and rejects a bad address', () => {
    expect(isValidEmail('pat@home.org')).toBe(true)
    expect(isValidEmail('not-an-email')).toBe(false)
    const href = mailtoHref({ to: 'pat@home.org', subject: 'Code', body: 'Hello' })
    expect(href).toMatch(/^mailto:pat%40home\.org\?/)
    expect(href).toMatch(/subject=Code/)
  })

  it('uses the Custom SMTP hook when configured, otherwise falls back to mailto', async () => {
    expect(smtpHookUrl({})).toBeNull()
    expect(smtpHookUrl({ VITE_BLOOM_SMTP_HOOK: 'https://mail.example/send' })).toBe('https://mail.example/send')
    const email = classroomJoinEmail({ to: 'pat@home.org', className: 'Room 4', joinCode: 'K7Q2MX' })
    expect(await sendBloomEmail(email)).toBe('mailto')

    vi.stubEnv('VITE_BLOOM_SMTP_HOOK', 'https://mail.example/send')
    const fetchImpl = vi.fn(async () => ({ ok: true })) as unknown as typeof fetch
    expect(await sendBloomEmail(email, fetchImpl)).toBe('smtp')
    expect(fetchImpl).toHaveBeenCalled()
    vi.unstubAllEnvs()
  })
})
