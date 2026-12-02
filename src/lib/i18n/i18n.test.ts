import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pickVoiceFor, sayQueue, stopSpeaking } from './voice'
import { lineUtterances, phraseUtterances } from './say'
import { STRINGS } from './strings'
import { PHRASES, translate } from './translations'
import { PRESET_PHRASES } from '../board/presets'
import { LANG_CODES, SIGN_LANGUAGE_FOLLOWS_SPOKEN, heritageSignLanguageOf, signLanguageOf, spokenLangsForSignSteps } from './languages'
import {
  applyHomeDefault, detectLanguage, getActiveLanguage, getLanguages, loadLanguages, normalizeLanguages, resetLanguageStore,
  setActiveLanguage, setLanguages, suggestedPair, swapLanguages, toggleLanguage,
} from './langPrefs'

const v = (lang: string, name = lang, localService = true) => ({ lang, name, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice

describe('voice choice by language', () => {
  it('Spanish prefers es-US, then es-MX, then es-ES; Chinese prefers zh-CN, accepts zh_TW style tags', () => {
    expect(pickVoiceFor('es', [v('es-ES'), v('es-MX'), v('es-US')])?.lang).toBe('es-US')
    expect(pickVoiceFor('es', [v('es-ES'), v('es-MX')])?.lang).toBe('es-MX')
    expect(pickVoiceFor('es', [v('en-US'), v('es-ES')])?.lang).toBe('es-ES')
    expect(pickVoiceFor('zh', [v('zh_TW'), v('en-US')])?.lang).toBe('zh_TW')
    expect(pickVoiceFor('zh', [v('zh-TW'), v('zh-CN')])?.lang).toBe('zh-CN')
  })
  it('no voice for the language -> undefined (the picker shows "no voice")', () => {
    expect(pickVoiceFor('zh', [v('en-US'), v('es-US')])).toBeUndefined()
    expect(pickVoiceFor('es', [])).toBeUndefined()
  })
})

/** Fake speechSynthesis: records speak() and lets the test end each utterance. */
function fakeSynth() {
  const spoken: { text: string; lang: string }[] = []
  let currentU: { onend: (() => void) | null } | null = null
  const synth = {
    speak: vi.fn((u: { text: string; lang: string; onend: (() => void) | null }) => { spoken.push({ text: u.text, lang: u.lang }); currentU = u }),
    cancel: vi.fn(() => { currentU = null }),
    getVoices: () => [v('en-US', 'Samantha'), v('es-US'), v('zh-CN')],
  }
  class U { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t } }
  Object.assign(window, { speechSynthesis: synth, SpeechSynthesisUtterance: U })
  return { spoken, synth, end: async () => { const u = currentU; currentU = null; u?.onend?.(); await Promise.resolve(); await Promise.resolve() } }
}

describe('sayQueue: one utterance at a time, interruptible', () => {
  afterEach(() => { stopSpeaking(); delete (window as unknown as Record<string, unknown>).speechSynthesis })
  it('two languages: Spanish starts only after English ended', async () => {
    const f = fakeSynth()
    const done = sayQueue([{ text: 'Are you hungry?', lang: 'en' }, { text: '¿Tienes hambre?', lang: 'es' }])
    await Promise.resolve()
    expect(f.spoken).toEqual([{ text: 'Are you hungry?', lang: 'en-US' }])
    await f.end()
    expect(f.spoken.map((s) => s.lang)).toEqual(['en-US', 'es-US'])
    await f.end()
    await done
    expect(f.spoken).toHaveLength(2)
  })
  it('a new line interrupts the old queue: the rest of the old queue is never spoken', async () => {
    const f = fakeSynth()
    void sayQueue([{ text: 'one', lang: 'en' }, { text: 'uno', lang: 'es' }])
    await Promise.resolve()
    void sayQueue([{ text: '你好', lang: 'zh' }])
    await Promise.resolve(); await Promise.resolve()
    expect(f.synth.cancel).toHaveBeenCalled()
    await f.end(); await f.end()
    expect(f.spoken.map((s) => s.text)).toEqual(['one', '你好'])
  })
  it('stopSpeaking() cancels mid-queue', async () => {
    const f = fakeSynth()
    const p = sayQueue([{ text: 'a', lang: 'en' }, { text: 'b', lang: 'es' }])
    await Promise.resolve()
    stopSpeaking()
    await p
    expect(f.spoken.map((s) => s.text)).toEqual(['a'])
  })
})

describe('what gets said, 1 vs 2 languages', () => {
  it('app lines: one language only in that language; two languages primary first', () => {
    expect(lineUtterances((s) => s.hi('Eva'), ['es'])).toEqual([{ text: '¡Hola, Eva!', lang: 'es' }])
    expect(lineUtterances((s) => s.hi('Eva'), ['en', 'zh'])).toEqual([{ text: 'Hi Eva!', lang: 'en' }, { text: '你好，Eva！', lang: 'zh' }])
    expect(lineUtterances((s) => s.hi('Eva'), ['es', 'en']).map((u) => u.lang)).toEqual(['es', 'en'])
  })
  it('phrases: English plus each saved translation; no translation -> that slot is skipped; typed Spanish stays Spanish', () => {
    expect(phraseUtterances('Are you hungry?', ['en', 'es'])).toEqual([{ text: 'Are you hungry?', lang: 'en' }, { text: '¿Tienes hambre?', lang: 'es' }])
    expect(phraseUtterances('The purple dinosaur dances', ['en', 'es'])).toEqual([{ text: 'The purple dinosaur dances', lang: 'en' }])
    expect(phraseUtterances('¿Quieres jugar?', ['en', 'es'], 'es')).toEqual([{ text: '¿Quieres jugar?', lang: 'es' }])
  })
  it('every preset board phrase has Spanish and Chinese', () => {
    for (const p of PRESET_PHRASES) for (const l of ['es', 'zh'] as const) expect(translate(p, l), `${p} ${l}`).toBeTruthy()
    expect(Object.keys(PHRASES).length).toBeGreaterThanOrEqual(PRESET_PHRASES.length)
  })
  it('letters: Spanish letter names; English and Chinese use the letter', () => {
    expect('BVWHY'.split('').map((l) => STRINGS.es.letter(l))).toEqual(['be', 've', 'doble ve', 'hache', 'ye'])
    for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { expect(STRINGS.es.letter(l)).toBeTruthy(); expect(STRINGS.zh.letter(l)).toBe(l); expect(STRINGS.en.letter(l)).toBe(l) }
  })
  it('praise in every language names the word the child spelled', () => {
    for (const l of LANG_CODES) expect(STRINGS[l].praise('APPLE')).toContain('apple')
  })
})

describe('language choice and the active language', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); resetLanguageStore() })
  it('one-tap toggling: add a second, replace the second, remove one, never zero', () => {
    expect(toggleLanguage(['en'], 'es')).toEqual(['en', 'es'])
    expect(toggleLanguage(['en', 'es'], 'zh')).toEqual(['en', 'zh'])
    expect(toggleLanguage(['en', 'es'], 'en')).toEqual(['es'])
    expect(toggleLanguage(['es'], 'es')).toEqual(['es'])
    expect(swapLanguages(['en', 'zh'])).toEqual(['zh', 'en'])
    expect(normalizeLanguages(['xx', 'es', 'es', 'zh', 'en'])).toEqual(['es', 'zh'])
  })
  it('the picker choice persists on the device and survives a reload', () => {
    expect(loadLanguages()).toBeNull()
    setLanguages(['en', 'zh'])
    expect(JSON.parse(localStorage.getItem('bloom:languages')!)).toEqual(['en', 'zh'])
    resetLanguageStore() // like reopening the app
    expect(getLanguages()).toEqual(['en', 'zh'])
  })
  it('home languages are the default until someone picks; then the pick wins', () => {
    expect(suggestedPair(['es', 'en'])).toEqual(['en', 'es'])
    applyHomeDefault(['es'])
    expect(getLanguages()).toEqual(['es'])
    setLanguages(['en', 'zh'])
    applyHomeDefault(['es', 'en'])
    expect(getLanguages()).toEqual(['en', 'zh'])
  })
  it('active language follows the child (only among the ones on) and resets sensibly', () => {
    setLanguages(['en', 'es'])
    expect(getActiveLanguage()).toBe('en')
    setActiveLanguage('es'); expect(getActiveLanguage()).toBe('es')
    setActiveLanguage('zh'); expect(getActiveLanguage()).toBe('es') // not on: ignored
    setLanguages(['en']); expect(getActiveLanguage()).toBe('en')
  })
  it('detects the language of typed text', () => {
    expect(detectLanguage('¿Tienes hambre?', ['en', 'es'])).toBe('es')
    expect(detectLanguage('quiero agua', ['en', 'es'])).toBe('es')
    expect(detectLanguage('我饿了', ['en', 'zh'])).toBe('zh')
    expect(detectLanguage('I want water', ['en', 'es'])).toBe('en')
    expect(detectLanguage('quiero agua', ['en'])).toBe('en')
  })
})

describe('sign language vs spoken language', () => {
  it('is ASL only while SIGN_LANGUAGE_FOLLOWS_SPOKEN is false, with heritage pairings kept for later', () => {
    expect(SIGN_LANGUAGE_FOLLOWS_SPOKEN).toBe(false)
    expect(signLanguageOf('en')).toBe('ASL')
    expect(signLanguageOf('es')).toBe('ASL')
    expect(signLanguageOf('zh')).toBe('ASL')
    expect(heritageSignLanguageOf('es')).toBe('LSM')
    expect(heritageSignLanguageOf('zh')).toBe('CSL')
    expect(spokenLangsForSignSteps(['en', 'es'])).toEqual(['en'])
    expect(spokenLangsForSignSteps(['en', 'es'], true)).toEqual(['en', 'es'])
    expect(spokenLangsForSignSteps(['es', 'zh'], true)).toEqual(['es', 'zh'])
  })
})
