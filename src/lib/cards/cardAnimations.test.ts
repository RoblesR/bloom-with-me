import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { CARD_DANCE_CLIPS, cardAnimationKey, cardDanceClip, cardDancePoster, hasCardDance } from './cardAnimations'

describe('card celebration dance lookup', () => {
  it('maps the 5 pilot words to their dance clips, whatever the case or punctuation', () => {
    for (const w of ['apple', 'peas', 'dog', 'cat', 'snake']) {
      expect(cardDanceClip(w)).toBe('/card-animations/' + w + '-dance.mp4')
      expect(cardDanceClip(w.toUpperCase() + '!')).toBe('/card-animations/' + w + '-dance.mp4')
      expect(cardDancePoster(w)).toBe('/cards/' + w + '-card.webp?v=sq1')
      expect(hasCardDance(w)).toBe(true)
    }
  })
  it('returns nothing for words without a dance yet, and never matches "hot dog" to DOG', () => {
    for (const w of ['cow', 'banana', 'hot dog', 'Aa', '']) {
      expect(cardDanceClip(w)).toBeUndefined()
      expect(hasCardDance(w)).toBe(false)
    }
    expect(cardAnimationKey('Hot dog')).toBe('HOTDOG')
  })
  it('ships every mapped clip and poster in public/', () => {
    for (const [k, src] of Object.entries(CARD_DANCE_CLIPS)) {
      expect(existsSync('public' + src)).toBe(true)
      expect(existsSync('public' + CARD_DANCE_CLIPS[k].replace('/card-animations/', '/card-animations/'))).toBe(true)
      expect(existsSync('public/cards/' + k.toLowerCase() + '-card.webp')).toBe(true)
    }
  })
})
