import { describe, it, expect } from 'vitest'
import { parseChoices } from './choices'
import { detectConcepts, restroomPictogram, pictogramFor } from './concepts'
import { planOutput } from './plan'

describe('parseChoices', () => {
  it('splits a two-place choice and keeps the prompt', () => {
    expect(parseChoices("Do you want to go to McDonald's or Burger King?")).toEqual({
      prompt: 'Do you want to go to',
      options: ["McDonald's", 'Burger King'],
    })
  })
  it('handles comma lists with Oxford "or"', () => {
    expect(parseChoices('Do you want apple, banana, or grapes?')?.options).toEqual(['apple', 'banana', 'grapes'])
  })
  it('handles any place the parent names', () => {
    expect(parseChoices("Do you want to go to Rosa's Tacos or the park?")?.options).toEqual(["Rosa's Tacos", 'park'])
  })
  it('drops filler words around options', () => {
    expect(parseChoices('Do you want water or juice now?')?.options).toEqual(['water', 'juice'])
  })
  it('returns null for non-choice phrases and "or not" yes/no questions', () => {
    expect(parseChoices('Are you hungry?')).toBeNull()
    expect(parseChoices('Do you want more or not?')).toBeNull()
    expect(parseChoices('Order the food')).toBeNull()
  })
})

describe('concepts and pictograms', () => {
  it('detects food, drink, restroom', () => {
    expect(detectConcepts('Are you hungry?')).toEqual(['food'])
    expect(detectConcepts('Do you want some water?')).toEqual(['drink'])
    expect(detectConcepts('Do you need to go to the restroom?')).toContain('restroom')
  })
  it('selects the restroom pictogram from the child profile sex', () => {
    expect(restroomPictogram('boy')).toBe('restroom-boy')
    expect(restroomPictogram('girl')).toBe('restroom-girl')
    expect(restroomPictogram('unspecified')).toBe('restroom-any')
    expect(restroomPictogram(null)).toBe('restroom-any')
    expect(pictogramFor('Do you need the bathroom?', 'girl')).toBe('restroom-girl')
    expect(pictogramFor('Do you need the bathroom?', 'boy')).toBe('restroom-boy')
  })
})

describe('planOutput (triple channel)', () => {
  it('always produces speech, sign text and a picture', () => {
    const p = planOutput('Are you hungry?', 'boy')
    expect(p.speech).toBe('Are you hungry?')
    expect(p.signText).toBe('Are you hungry?')
    expect(p.picture).toMatchObject({ kind: 'single', card: { pictogram: 'food' } })
    expect(p.answerCards).toBe(true)
  })
  it('renders one card per option, unknown places get a generic place picture', () => {
    const p = planOutput("Do you want to go to McDonald's or Burger King?")
    expect(p.picture.kind).toBe('choices')
    if (p.picture.kind !== 'choices') return
    expect(p.picture.cards.map((c) => [c.label, c.pictogram])).toEqual([["McDonald's", 'place'], ['Burger King', 'place']])
    expect(p.picture.cards[0].photoKey).toBe('mcdonald-s')
  })
  it('known-concept options get their pictogram', () => {
    const p = planOutput('Do you want water or juice?')
    if (p.picture.kind !== 'choices') throw new Error('expected choices')
    expect(p.picture.cards.map((c) => c.pictogram)).toEqual(['drink', 'drink'])
  })
})
