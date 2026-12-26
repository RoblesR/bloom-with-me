import { describe, expect, it } from 'vitest'
import { FOOD_GROUPS, FOOD_ITEMS, foodGroupOf, foodItemsFor } from './foodGroups'
import { planOutput } from './plan'
import { LEGACY_SEED_PHRASES } from '../phrases/phrases'
import { FRUIT_WORDS } from '../lessons/daily'

describe('Food section: four subgroups', () => {
  it('has exactly Fast food, Home food, Fruits, Vegetables and Candy', () => {
    expect(FOOD_GROUPS.map((g) => g.label)).toEqual(['Fast food', 'Home food', 'Fruits', 'Vegetables', 'Candy'])
  })
  it('every starter food card is in exactly one subgroup, and every subgroup has cards', () => {
    for (const f of FOOD_ITEMS) expect(foodGroupOf(f.text), f.text).toBe(f.group)
    for (const g of FOOD_GROUPS) expect(foodItemsFor(g.id).length, g.label).toBeGreaterThan(0)
    expect(new Set(FOOD_ITEMS.map((f) => f.id)).size).toBe(FOOD_ITEMS.length)
  })
  it('sorts everyday food into the right subgroup', () => {
    expect(foodGroupOf('Pizza')).toBe('fast')
    expect(foodGroupOf('Do you want french fries?')).toBe('fast')
    expect(foodGroupOf("Do you want to go to McDonald's or Burger King?")).toBe('fast')
    expect(foodGroupOf('Candy')).toBe('candy')
    expect(foodGroupOf('Do you want ice cream?')).toBe('candy')
    expect(foodGroupOf('Gummy bears')).toBe('candy')
    expect(foodGroupOf('Are you hungry?')).toBe('home')
    expect(foodGroupOf('Do you want some water?')).toBe('home')
    expect(FOOD_ITEMS.some((f) => f.text === 'Soda')).toBe(false)
    expect(FOOD_ITEMS.some((f) => f.text === 'Soda pop')).toBe(true)
    expect(foodGroupOf('Do you want some soda?')).toBe('home')
    expect(foodGroupOf('Carrot')).toBe('vegetables')
    expect(foodGroupOf('Green bell pepper')).toBe('vegetables')
    expect(foodGroupOf('Do you want some broccoli?')).toBe('vegetables')
    expect(foodGroupOf('Do you want an apple?')).toBe('fruits')
    for (const w of FRUIT_WORDS) expect(foodGroupOf(w), w).toBe('fruits')
  })
  it('things that are not food stay out of Food', () => {
    for (const t of ['Do you need to go to the restroom?', 'Do you want to play?', 'Time to go home.', 'We are going in the car.', 'Does something hurt?']) expect(foodGroupOf(t), t).toBeNull()
  })
  it('a family\'s own saved cards and custom words are grouped by what they say, with nothing to migrate', () => {
    expect(foodGroupOf('Kiwi')).toBe('fruits')
    expect(foodGroupOf('Jaden wants nachos and chips')).toBe('fast')
    expect(foodGroupOf('Lunch at grandma\'s')).toBe('home')
  })
  it('every existing starter phrase that is about food lands in a subgroup', () => {
    const food = LEGACY_SEED_PHRASES.filter((p) => foodGroupOf(p))
    expect(food.length).toBeGreaterThanOrEqual(3)
    for (const p of food) expect(FOOD_GROUPS.map((g) => g.id)).toContain(foodGroupOf(p))
  })
  it('a starter card is hidden when the family already saved the same card', () => {
    expect(foodItemsFor('fruits', ['apple']).some((f) => f.text === 'Apple')).toBe(false)
    expect(foodItemsFor('fruits', []).some((f) => f.text === 'Apple')).toBe(true)
  })
})

describe('triple channel on every food card', () => {
  it('voice, sign text and a picture are all there for every food item (no generated signing: the sign text is resolved to real clips or shows the usual placeholder)', () => {
    for (const f of FOOD_ITEMS) {
      const plan = planOutput(f.text)
      expect(plan.speech.trim(), f.text).not.toBe('')
      expect(plan.signText.trim(), f.text).not.toBe('')
      expect(plan.picture.kind, f.text).toBe('single')
      if (plan.picture.kind === 'single') expect(plan.picture.card.photoKey, f.text).toBeTruthy()
    }
  })
})
