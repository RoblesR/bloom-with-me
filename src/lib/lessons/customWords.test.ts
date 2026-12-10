import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { addCustomWord, cleanWord, listCustomWords, removeCustomWord } from './customWords'
import { translate } from '../i18n/translations'
import { builtInDefinition, getCustomDefinition } from '../cards/definitions'
import { getPhoto } from '../board/photos'
import { phrasePhotoKey } from '../board/plan'
import { listPhrases } from '../phrases/phrases'
import { I18N_TEXTS } from '../wordloop/useWordLoop'
import { FRUIT_WORDS } from './daily'
import { CARD_LIBRARY } from './lessons'

beforeEach(() => setStore(new MemoryStore()))

describe('custom words', () => {
  it('a teacher creates a word with a Spanish name, a definition and a picture; it is listed, translated, on the Talk board', async () => {
    const pic = new Blob([new Uint8Array(8)], { type: 'image/jpeg' })
    const made = await addCustomWord({ word: ' thank you! ', es: 'gracias a todos', definition: 'What we say when someone is kind.', picture: pic })
    expect(made).toMatchObject({ word: 'THANK YOU', es: 'gracias a todos' })
    expect((await listCustomWords()).map((c) => c.word)).toEqual(['THANK YOU'])
    expect(translate('thank you', 'es')).toBe('gracias a todos')
    expect(await getCustomDefinition('THANK YOU')).toBe('What we say when someone is kind.')
    expect(await getPhoto(phrasePhotoKey('THANK YOU'))).toBeTruthy()
    expect((await listPhrases()).some((p) => p.text.toLowerCase() === 'thank you')).toBe(true)
  })
  it('Spanish, definition and picture are optional; the word alone is enough; an empty word is refused', async () => {
    expect(await addCustomWord({ word: '  !! ' })).toBeNull()
    const made = await addCustomWord({ word: 'zebra' })
    expect(made).toMatchObject({ word: 'ZEBRA' })
    expect(made?.es).toBeUndefined()
    expect(translate('zebra', 'es')).toBeNull()
  })
  it('adding the same word again updates it instead of duplicating it; remove works', async () => {
    await addCustomWord({ word: 'zebra', es: 'cebra' })
    await addCustomWord({ word: 'ZEBRA', es: 'cebra rayada' })
    expect(await listCustomWords()).toHaveLength(1)
    expect(translate('zebra', 'es')).toBe('cebra rayada')
    await removeCustomWord('zebra')
    expect(await listCustomWords()).toHaveLength(0)
    expect(translate('zebra', 'es')).toBeNull()
  })
  it('cleanWord keeps letters and single spaces only', () => {
    expect(cleanWord("Don't  touch!")).toBe('DONT TOUCH')
  })
})

describe('Spanish celebration text uses the Spanish name of the word', () => {
  it('apple -> "manzana", never the English word inside the Spanish sentence', () => {
    const es = I18N_TEXTS.praise('APPLE', 'es')!
    expect(es).toContain('manzana')
    expect(es.toLowerCase()).not.toContain('apple')
    expect(I18N_TEXTS.praise('APPLE', 'en')).toBe('You just spelled apple, great job!')
    expect(I18N_TEXTS.praise('APPLE', 'zh')).toContain('苹果')
  })
  it('every fruit and lesson word that has a Spanish translation says it; none leaks the English word', () => {
    const all = [...FRUIT_WORDS, ...Object.values(CARD_LIBRARY).flat().map((c) => c.word)]
    for (const w of all) {
      const name = translate(w.toLowerCase(), 'es')
      const line = I18N_TEXTS.praise(w, 'es')!
      if (name) {
        expect(line.toLowerCase(), w).toContain(name.toLowerCase())
        if (name.toLowerCase() !== w.toLowerCase()) expect(line.toLowerCase(), w).not.toContain(w.toLowerCase())
      }
    }
  })
  it('a word with no Spanish name gets a generic Spanish praise without the English word', () => {
    const line = I18N_TEXTS.praise('ZEBRA', 'es')!
    expect(line.toLowerCase()).not.toContain('zebra')
    expect(line).toMatch(/Muy bien/)
    expect(I18N_TEXTS.praise('ZEBRA', 'zh')).not.toMatch(/zebra/i)
  })
  it('a custom word with a Spanish name is said in Spanish too', async () => {
    await addCustomWord({ word: 'zebra', es: 'cebra' })
    expect(I18N_TEXTS.praise('ZEBRA', 'es')).toContain('cebra')
    expect(I18N_TEXTS.say('ZEBRA', 'es')).toBe('Cebra')
  })
})

describe('fruit definitions are hand-written', () => {
  it('apple keeps its definition', () => { expect(builtInDefinition('APPLE')).toMatch(/round fruit/) })
})
