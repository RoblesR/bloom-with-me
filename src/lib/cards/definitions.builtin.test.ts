import { describe, expect, it } from 'vitest'
import { builtInDefinition, fallbackDefinition } from './definitions'
import { CARD_LIBRARY } from '../lessons/lessons'
import { FRUIT_WORDS } from '../lessons/daily'
import { NUMBER_WORDS } from '../lessons/numbers'
import { FOOD_ITEMS } from '../board/foodGroups'
import { SEED_PHRASES } from '../phrases/phrases'
import { PRESET_PHRASES } from '../board/presets'
import { TRACE_WORDS } from '../../pages/Trace'

const all = [
  ...Object.values(CARD_LIBRARY).flat().map((c) => c.word), ...TRACE_WORDS, ...FRUIT_WORDS, ...NUMBER_WORDS,
  ...FOOD_ITEMS.map((f) => f.text), ...SEED_PHRASES, ...PRESET_PHRASES,
]

describe('every built-in card has a definition for its flip side', () => {
  it.each([...new Set(all)])('%s', (text) => {
    const d = builtInDefinition(text)
    expect(d, text).toBeTruthy()
    expect(d!.trim().length).toBeGreaterThan(10)
  })
  it('SODA reads the SODA POP definition, without a separate SODA card', () => {
    expect(builtInDefinition('SODA POP')).toBe('A sweet, fizzy drink with tiny bubbles.')
    expect(builtInDefinition('SODA')).toBe(builtInDefinition('SODA POP'))
  })
  it('STORE uses “people buy”, never the old “people buys” typo', () => {
    expect(builtInDefinition('STORE')).toBe('A place where people buy food, clothes and toys.')
    expect(builtInDefinition('STORE')).not.toMatch(/people buys/)
  })
  it('the bell pepper card uses Ricardo’s definition', () => {
    const want = 'A bell pepper is eaten raw or cooked, in red, yellow, or green. It makes food colorful and delicious.'
    for (const t of ['Bell pepper', 'green bell pepper', 'PEPPER']) expect(builtInDefinition(t)).toBe(want)
  })
  it('a card with no definition anywhere gets a gentle line, never blank', () => {
    expect(fallbackDefinition('Zorbleflap')).toMatch(/new word/)
    expect(fallbackDefinition('Do you like trains?')).toMatch(/say it together/)
    expect(fallbackDefinition('')).toBeTruthy()
  })
})
