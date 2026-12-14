import { I18N_TEXTS } from '../wordloop/useWordLoop'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pickVoiceFor, sayQueue, speakChain, speakOne, stopSpeaking } from './voice'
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
  const voiceNames: (string | undefined)[] = []
  let voices = [v('en-US', 'Samantha'), v('es-US'), v('zh-CN')]
  const changed = new Set<() => void>()
  let currentU: { onend: (() => void) | null; onerror?: ((e: unknown) => void) | null } | null = null
  const synth = {
    speak: vi.fn((u: { text: string; lang: string; voice?: { name: string } | null; onend: (() => void) | null }) => {
      spoken.push({ text: u.text, lang: u.lang }); voiceNames.push(u.voice?.name); currentU = u
    }),
    cancel: vi.fn(() => { currentU = null }),
    getVoices: () => voices,
    addEventListener: (_: string, fn: () => void) => { changed.add(fn) },
    removeEventListener: (_: string, fn: () => void) => { changed.delete(fn) },
  }
  class U { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t } }
  Object.assign(window, { speechSynthesis: synth, SpeechSynthesisUtterance: U })
  return {
    spoken, synth, voiceNames,
    setVoices: (list: SpeechSynthesisVoice[]) => { voices = list },
    fireVoicesChanged: () => changed.forEach((fn) => fn()),
    fail: (error: string) => { const u = currentU; currentU = null; u?.onerror?.({ error }) },
    end: async () => { const u = currentU; currentU = null; u?.onend?.(); await Promise.resolve(); await Promise.resolve() } }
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
    expect('BVWHY'.split('').map((l) => STRINGS.es.letter(l))).toEqual(['be', 'uve', 'uve doble', 'hache', 'i griega'])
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

describe('Spanish speech on the tablet (English first, then Spanish)', () => {
  it('Spanish Y is said as "i griega": the browser speech gets the text "i griega", never "Y" or "ye"', async () => {
    expect(I18N_TEXTS.letter('Y', 'es')).toBe('i griega')
    expect(I18N_TEXTS.letter('y', 'es')).toBe('i griega')
    const f = fakeSynth()
    const p = speakChain([{ text: I18N_TEXTS.letter('Y', 'en'), lang: 'en' }, { text: I18N_TEXTS.letter('Y', 'es'), lang: 'es' }])
    await Promise.resolve()
    await f.end(); await f.end(); await p
    expect(f.spoken).toEqual([{ text: 'Y', lang: 'en-US' }, { text: 'i griega', lang: 'es-US' }])
  })

  it('a word card that is just the letter Y: Spanish praise and word speech say "i griega"; English still says "Y"', () => {
    expect(I18N_TEXTS.praise('Y', 'es')).toBe(STRINGS.es.praise('i griega'))
    expect(I18N_TEXTS.praise('Y', 'es')).toContain('i griega')
    expect(I18N_TEXTS.say('Y', 'es')).toBe('i griega')
    expect(I18N_TEXTS.praise('Y', 'en')).toBe('You just spelled y, great job!')
    expect(I18N_TEXTS.say('Y', 'en')).toBe('Y')
    // normal words are unchanged
    expect(I18N_TEXTS.say('DAD', 'es')).toBe('Papá')
  })

  afterEach(() => { vi.useRealTimers(); stopSpeaking(); delete (window as unknown as Record<string, unknown>).speechSynthesis })

  it('every Spanish letter name is the one Ricardo listed', () => {
    const names = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => STRINGS.es.letter(l))
    expect(names).toEqual(['a', 'be', 'ce', 'de', 'e', 'efe', 'ge', 'hache', 'i', 'jota', 'ka', 'ele', 'eme', 'ene', 'o', 'pe', 'cu', 'erre', 'ese', 'te', 'u', 'uve', 'uve doble', 'equis', 'i griega', 'zeta'])
  })

  it('the common word cards all have a Spanish word', () => {
    const want: Record<string, string> = { mom: 'mamá', dad: 'papá', apple: 'manzana', orange: 'naranja', water: 'agua' }
    for (const [en, es] of Object.entries(want)) expect(translate(en, 'es')).toBe(es)
  })

  it('a Spanish line gets a Spanish voice and the es-US language tag; English keeps its own', async () => {
    const f = fakeSynth()
    const done = speakChain([{ text: 'Apple', lang: 'en' }, { text: 'Manzana', lang: 'es' }])
    await Promise.resolve()
    await f.end(); await f.end(); await done
    expect(f.spoken).toEqual([{ text: 'Apple', lang: 'en-US' }, { text: 'Manzana', lang: 'es-US' }])
  })

  it('English then Spanish: the Spanish utterance is only spoken from the English one\'s onend, never queued together', async () => {
    const f = fakeSynth()
    const done = speakChain([{ text: 'Mom', lang: 'en' }, { text: 'Mamá', lang: 'es' }])
    await Promise.resolve()
    expect(f.spoken.map((s) => s.text)).toEqual(['Mom']) // Spanish waits
    await Promise.resolve(); await Promise.resolve()
    expect(f.spoken.map((s) => s.text)).toEqual(['Mom'])
    await f.end()
    expect(f.spoken.map((s) => s.text)).toEqual(['Mom', 'Mamá'])
    await f.end(); await done
  })

  it('with only an es-MX voice installed, Spanish uses it; with no Spanish voice it is still tagged es-US (never skipped, never read as English)', async () => {
    const f = fakeSynth()
    f.setVoices([v('en-US', 'Samantha'), v('es-MX', 'Paulina')])
    const a = speakOne({ text: 'Agua', lang: 'es' })
    await f.end(); await a
    expect(f.spoken[0]).toEqual({ text: 'Agua', lang: 'es-MX' }); expect(f.voiceNames[0]).toBe('Paulina')
    f.setVoices([v('en-US', 'Samantha')])
    const b = speakOne({ text: 'Papá', lang: 'es' })
    await f.end(); await b
    expect(f.spoken[1]).toEqual({ text: 'Papá', lang: 'es-US' }); expect(f.voiceNames[1]).toBeUndefined()
  })

  it('Android loads voices late: Spanish waits for voiceschanged and then gets the Spanish voice', async () => {
    vi.useFakeTimers()
    const f = fakeSynth()
    f.setVoices([])
    const p = speakOne({ text: 'Naranja', lang: 'es' })
    await vi.advanceTimersByTimeAsync(300)
    expect(f.spoken).toEqual([]) // nothing spoken with the wrong voice yet
    f.setVoices([v('en-US', 'Samantha'), v('es-US', 'Google español de Estados Unidos')])
    f.fireVoicesChanged()
    await vi.advanceTimersByTimeAsync(0)
    expect(f.spoken).toEqual([{ text: 'Naranja', lang: 'es-US' }]); expect(f.voiceNames).toEqual(['Google español de Estados Unidos'])
    await f.end(); await p
  })

  it('if the voice list never arrives, Spanish is still spoken after a short wait', async () => {
    vi.useFakeTimers()
    const f = fakeSynth()
    f.setVoices([])
    const p = speakOne({ text: 'Mamá', lang: 'es' })
    await vi.advanceTimersByTimeAsync(2000)
    expect(f.spoken).toEqual([{ text: 'Mamá', lang: 'es-US' }]); expect(f.voiceNames).toEqual([undefined])
    await f.end(); await p
  })

  it('a failing Spanish voice is retried once with just the language tag instead of going silent', async () => {
    const f = fakeSynth()
    const p = speakOne({ text: 'Manzana', lang: 'es' })
    await Promise.resolve()
    f.fail('synthesis-failed')
    await Promise.resolve()
    expect(f.spoken).toHaveLength(2)
    expect(f.spoken[1]).toEqual({ text: 'Manzana', lang: 'es-US' }); expect(f.voiceNames).toEqual(['es-US', undefined])
    await f.end(); await p
  })
})
