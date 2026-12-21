import { describe, expect, it } from 'vitest'
import { builtinPhotoInText, builtinPhotoUrl } from './builtinPhotos'

describe('built-in card pictures', () => {
  it('DOG has the built-in Frenchie picture; other words do not', () => {
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('CAT')).toBeUndefined()
    expect(builtinPhotoUrl('HOT DOG')).toBeUndefined()
  })
  it('a Talk board sentence about a dog gets the DOG picture, but hot dog does not', () => {
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoInText('I want a hot dog')).toBeUndefined()
    expect(builtinPhotoInText('hot dogs')).toBeUndefined()
    expect(builtinPhotoInText('I want apple')).toBeUndefined()
  })

  it('BLUEBERRY, GRAPES, CARROT and CALABAZA have built-in cartoon pictures, with plurals', () => {
    expect(builtinPhotoUrl('BLUEBERRY')).toBe('/cards/blueberry-card.webp')
    expect(builtinPhotoUrl('blueberries')).toBe('/cards/blueberry-card.webp')
    expect(builtinPhotoUrl('GRAPES')).toBe('/cards/grapes-card.webp')
    expect(builtinPhotoUrl('grape')).toBe('/cards/grapes-card.webp')
    expect(builtinPhotoUrl('Carrot')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoUrl('carrots')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoUrl('CALABAZA')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoUrl('calabazas')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoUrl('squash')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
  })
  it('Talk board sentences about the produce get its picture; grapefruit and acorn squash do not', () => {
    expect(builtinPhotoInText('I want blueberries')).toBe('/cards/blueberry-card.webp')
    expect(builtinPhotoInText('I want to eat grapes')).toBe('/cards/grapes-card.webp')
    expect(builtinPhotoInText('I want to eat a carrot')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoInText('I see a calabaza')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoInText('grapefruit')).toBeUndefined()
    expect(builtinPhotoInText('I want acorn squash')).toBeUndefined()
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
  })

  it('WATER has the built-in clear water bottle picture; watermelon does not', () => {
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('WATERMELON')).toBeUndefined()
    expect(builtinPhotoUrl('watermelon')).toBeUndefined()
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
  })
  it('Talk board sentences about water get the WATER picture, but watermelon does not', () => {
    expect(builtinPhotoInText('Do you want some water?')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('I want water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('watermelon')).toBeUndefined()
    expect(builtinPhotoInText('I want watermelon')).toBeUndefined()
    expect(builtinPhotoInText('Do you want some watermelon?')).toBeUndefined()
  })
})
