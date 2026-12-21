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
})
