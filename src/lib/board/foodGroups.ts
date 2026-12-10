import type { PictogramId } from './concepts'
import { FRUIT_WORDS } from '../lessons/daily'

/**
 * Food on the Talk board: ONE top-level "Food" section with four subgroups a child can browse on their own.
 * Every food card (the starter food cards below, the family's saved cards, custom words) lands in exactly one group by what
 * it says, so nothing food-related is scattered in the other sections. Each card is still a normal phrase:
 * tapping it runs the usual three channels (voice, sign video, picture); no signing is ever generated.
 */
export type FoodGroupId = 'fast' | 'home' | 'fruits' | 'candy'
export const FOOD_GROUPS: { id: FoodGroupId; label: string }[] = [
  { id: 'fast', label: 'Fast food' },
  { id: 'home', label: 'Home food' },
  { id: 'fruits', label: 'Fruits' },
  { id: 'candy', label: 'Candy' },
]

const has = (words: Set<string>, text: string, list: string[]) => list.some((k) => (k.includes(' ') ? text.includes(k) : words.has(k)))

/** Priority: Candy (sweets), Fast food (fried / junk / restaurant), Fruits, then Home food (meals, vegetables, drinks, home-cooked). */
const CANDY = ['candy', 'candies', 'chocolate', 'gummy', 'gummies', 'gummy bears', 'lollipop', 'sweets', 'cookie', 'cookies', 'cupcake', 'ice cream', 'marshmallow', 'marshmallows', 'jelly beans', 'bubble gum', 'donut', 'donuts', 'brownie']
const FAST = ['pizza', 'fries', 'french fries', 'burger', 'burgers', 'hamburger', 'cheeseburger', 'nugget', 'nuggets', 'chicken nuggets', 'hot dog', 'hot dogs', 'taco', 'tacos', "mcdonald's", 'mcdonalds', 'burger king', "wendy's", 'wendys', 'taco bell', 'fast food', 'fried', 'chips', 'soda', 'milkshake', 'restaurant']
const FRUIT = [...FRUIT_WORDS.map((f) => f.toLowerCase()), 'grape', 'berry', 'berries', 'fruit', 'fruits', 'strawberries', 'cherries', 'peaches', 'pears', 'apples', 'bananas', 'oranges', 'lemons']
const HOME = ['hungry', 'eat', 'eating', 'food', 'snack', 'snacks', 'lunch', 'dinner', 'breakfast', 'meal', 'sandwich', 'thirsty', 'water', 'drink', 'juice', 'milk', 'carrot', 'carrots', 'broccoli', 'vegetable', 'vegetables', 'soup', 'rice', 'egg', 'eggs', 'bread', 'cheese', 'chicken', 'pasta', 'cereal', 'yogurt', 'beans', 'salad']

/** Which Food subgroup a card belongs to, or null when the card is not about food. */
export function foodGroupOf(text: string): FoodGroupId | null {
  const t = text.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  const words = new Set(t.split(' '))
  if (has(words, t, CANDY)) return 'candy'
  if (has(words, t, FAST)) return 'fast'
  if (has(words, t, FRUIT)) return 'fruits'
  if (has(words, t, HOME)) return 'home'
  return null
}

export interface FoodItem { id: string; text: string; group: FoodGroupId; pictogram: PictogramId }

const item = (group: FoodGroupId, text: string, pictogram: PictogramId = 'food'): FoodItem => ({ id: `food:${group}:${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, text, group, pictogram })
const fruitPicture = (w: string): PictogramId => (['apple', 'banana', 'orange', 'grapes'].includes(w.toLowerCase()) ? (w.toLowerCase() as PictogramId) : 'food')

/** Starter food cards (virtual: not stored, so they can never clash with a family's own saved cards). */
export const FOOD_ITEMS: FoodItem[] = [
  item('fast', 'Pizza'), item('fast', 'French fries'), item('fast', 'Hamburger'), item('fast', 'Chicken nuggets'), item('fast', 'Hot dog'), item('fast', 'Taco'),
  item('home', 'Sandwich'), item('home', 'Soup'), item('home', 'Rice'), item('home', 'Eggs'), item('home', 'Carrot', 'carrot'), item('home', 'Broccoli', 'broccoli'),
  item('home', 'Water', 'drink'), item('home', 'Juice', 'drink'), item('home', 'Milk', 'drink'),
  ...FRUIT_WORDS.map((w) => item('fruits', w.charAt(0) + w.slice(1).toLowerCase(), fruitPicture(w))),
  item('candy', 'Candy'), item('candy', 'Chocolate'), item('candy', 'Cookie'), item('candy', 'Ice cream'), item('candy', 'Lollipop'), item('candy', 'Gummy bears'),
]

/** Starter cards for one subgroup, minus any the family already has saved (same words, ignoring case). */
export function foodItemsFor(group: FoodGroupId, savedTexts: string[] = []): FoodItem[] {
  const have = new Set(savedTexts.map((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()))
  return FOOD_ITEMS.filter((f) => f.group === group && !have.has(f.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()))
}
