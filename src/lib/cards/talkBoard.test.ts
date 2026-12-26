import { describe, expect, it } from 'vitest'
import { builtinPhotoInText, builtinPhotoUrl } from './builtinPhotos'
import { builtInDefinition } from './definitions'
import { LEGACY_SEED_PHRASES, SEED_PHRASES } from '../phrases/phrases'

describe('Talk board 3D square cards', () => {
  it('starter phrases get their matching built-in card', () => {
    expect(builtinPhotoInText('Does something hurt?')).toBe('/cards/hurt-card.webp')
    expect(builtinPhotoInText('We are going in the car.')).toBe('/cards/car-card.webp')
    expect(builtinPhotoInText('Time for school.')).toBe('/cards/school-card.webp')
    expect(builtinPhotoInText('Time to go home.')).toBe('/cards/home-card.webp')
    expect(builtinPhotoInText('Are you tired?')).toBe('/cards/tired-card.webp')
    expect(builtinPhotoInText('Are you sleepy?')).toBe('/cards/sleepy-card.webp')
    expect(builtinPhotoInText('Band-Aid')).toBe('/cards/band-aid-card.webp')
    expect(builtinPhotoInText('I need a band aid')).toBe('/cards/band-aid-card.webp')
    expect(builtinPhotoUrl('BANDAID')).toBe('/cards/band-aid-card.webp')
    expect(builtinPhotoInText('Are you hungry?')).toBe('/cards/hungry-card.webp')
    expect(builtinPhotoInText('I am hungry')).toBe('/cards/hungry-card.webp')
    expect(builtinPhotoUrl('HUNGRY')).toBe('/cards/hungry-card.webp')
  })
  it('does not steal pictures from other words', () => {
    expect(builtinPhotoInText('carrot')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoInText('I want a hot dog')).toBe('/cards/hot-dog-card.webp')
  })
  it('a new board seeds no sentence-style starter phrases; Are you sleepy? is a legacy starter', () => {
    expect(SEED_PHRASES).toEqual([])
    expect(LEGACY_SEED_PHRASES.filter((p) => p === 'Are you sleepy?')).toHaveLength(1)
    expect(LEGACY_SEED_PHRASES.indexOf('Are you sleepy?')).toBe(LEGACY_SEED_PHRASES.indexOf('Are you tired?') + 1)
  })
  it('definitions exist for the flip-back read-aloud', () => {
    for (const w of ['Are you sleepy?', 'Does something hurt?', 'We are going in the car.', 'Time for school.', 'Time to go home.', 'Are you tired?', 'Are you hungry?']) expect(builtInDefinition(w), w).toBeTruthy()
  })
})
