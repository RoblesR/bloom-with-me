import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { LANG_CODES } from './languages'
import { scopeOf } from '../cloud/syncedStore'
import {
  DEFAULT_PRAISE, ORG_SETTINGS_KEY, PRAISE_MAX_LEN, applyPraise, loadPraiseLines, praiseHint, praiseTemplate, resetPraiseCache, savePraiseLines,
} from './praiseLines'

beforeEach(() => { setStore(new MemoryStore()); resetPraiseCache() })
afterEach(() => { resetPraiseCache() })

describe('editable praise lines', () => {
  it('has a default with {word} for every supported spoken language', () => {
    for (const lang of LANG_CODES) {
      expect(DEFAULT_PRAISE[lang]).toMatch(/\{word\}/)
      expect(applyPraise(DEFAULT_PRAISE[lang], 'APPLE')).toContain('apple')
      expect(applyPraise(DEFAULT_PRAISE[lang], 'APPLE')).not.toContain('{word}')
    }
    expect(DEFAULT_PRAISE.en).toBe('You just spelled {word}, great job!')
    expect(DEFAULT_PRAISE.es).toBe('¡Acabas de deletrear {word}, buen trabajo!')
    expect(DEFAULT_PRAISE.zh).toBe('你刚刚拼出了 {word}，真棒！')
  })

  it('if {word} is missing, still says the line and appends the word', () => {
    expect(applyPraise('Great job!', 'APPLE')).toBe('Great job! apple')
    expect(applyPraise('Great job! ', 'APPLE')).toBe('Great job! apple')
  })

  it('blocks saving a line without {word}, or one over the length cap', () => {
    expect(praiseHint('You did it!')).toMatch(/\{word\}/)
    expect(praiseHint('x'.repeat(PRAISE_MAX_LEN + 1))).toMatch(/120/)
    expect(praiseHint('You just spelled {word}!')).toBeNull()
  })

  it('stores lines in synced org settings and uses them, with the defaults as the local fallback', async () => {
    expect(scopeOf(ORG_SETTINGS_KEY)).toBe('org')
    expect(praiseTemplate('es')).toBe(DEFAULT_PRAISE.es)
    const saved = await savePraiseLines({ es: '¡Muy bien, {word}!' })
    expect(saved.ok).toBe(true)
    expect(praiseTemplate('es')).toBe('¡Muy bien, {word}!')
    expect(applyPraise(praiseTemplate('es'), 'APPLE')).toBe('¡Muy bien, apple!')
    expect(praiseTemplate('en')).toBe(DEFAULT_PRAISE.en) // other languages stay on the default
    resetPraiseCache()
    expect((await loadPraiseLines()).es).toBe('¡Muy bien, {word}!')
    const blocked = await savePraiseLines({ en: 'No placeholder here' })
    expect(blocked).toMatchObject({ ok: false, lang: 'en' })
    expect(praiseTemplate('en')).toBe(DEFAULT_PRAISE.en)
  })
})

describe('custom praise in the WordLoop speech queue', () => {
  it('says the saved line in L1 then L2, before the word sign', async () => {
    vi.useFakeTimers()
    const { isLangCode } = await import('./languages')
    const { stringsFor } = await import('./strings')
    const { WordLoop } = await import('../wordloop/wordLoop')
    await savePraiseLines({ en: 'Yay, {word}!', es: '¡Bien, {word}!' })
    const log: string[] = []
    const run = (step: string, ctx: { signal: AbortSignal }) => new Promise<void>((resolve) => {
      log.push(step)
      const t = setTimeout(resolve, 10)
      ctx.signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
    })
    const loop = new WordLoop('APPLE', {
      fingerspellLetter: (_l, i, ctx, lang) => run(`fs-${lang}:${i}`, ctx),
      playWordSign: (w, ctx, lang) => run(`sign-${lang}:${w}`, ctx),
      speak: (text, ctx, lang) => run(`say-${lang}:${text}`, ctx),
    }, {
      pauseMs: 0,
      languages: () => ['en', 'es'],
      texts: {
        letter: (l, lang) => (isLangCode(lang) ? stringsFor(lang).letter(l) : l),
        praise: (w, lang) => (isLangCode(lang) ? stringsFor(lang).praise(w) : null),
        say: (w, lang) => (isLangCode(lang) ? w.toLowerCase() : null),
      },
    })
    for (let i = 0; i < 5; i++) loop.letterTraced()
    await vi.runAllTimersAsync()
    const praise = log.filter((s) => s.includes('Yay') || s.includes('Bien'))
    expect(praise).toEqual(['say-en:Yay, apple!', 'say-es:¡Bien, apple!'])
    expect(log.indexOf(praise[0])).toBeLessThan(log.findIndex((s) => s.startsWith('sign-')))
    expect(log.indexOf(praise[1])).toBeLessThan(log.findIndex((s) => s.startsWith('sign-')))
    vi.useRealTimers()
  })
})
