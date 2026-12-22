import type { PictogramId } from './concepts'
import { FRUIT_WORDS } from '../lessons/daily'

/**
 * Food on the Talk board: ONE top-level "Food" section with four subgroups a child can browse on their own.
 * Every food card (the starter food cards below, the family's saved cards, custom words) lands in exactly one group by what
 * it says, so nothing food-related is scattered in the other sections. Each card is still a normal phrase:
 * tapping it runs the usual three channels (voice, sign video, picture); no signing is ever generated.
 */
export type FoodGroupId = 'fast' | 'home' | 'fruits' | 'vegetables' | 'candy'
export const FOOD_GROUPS: { id: FoodGroupId; label: string }[] = [
  { id: 'fast', label: 'Fast food' },
  { id: 'home', label: 'Home food' },
  { id: 'fruits', label: 'Fruits' },
  { id: 'vegetables', label: 'Vegetables' },
  { id: 'candy', label: 'Candy' },
]

const has = (words: Set<string>, text: string, list: string[]) => list.some((k) => (k.includes(' ') ? text.includes(k) : words.has(k)))

/** Priority: Candy (sweets), Fast food (fried / junk / restaurant), Fruits, then Home food (meals, vegetables, drinks, home-cooked). */
const CANDY = ['candy', 'candies', 'chocolate', 'gummy', 'gummies', 'gummy bears', 'lollipop', 'sweets', 'cookie', 'cookies', 'cupcake', 'ice cream', 'marshmallow', 'marshmallows', 'jelly beans', 'bubble gum', 'donut', 'donuts', 'brownie']
const FAST = ['pizza', 'fries', 'french fries', 'burger', 'burgers', 'hamburger', 'cheeseburger', 'nugget', 'nuggets', 'chicken nuggets', 'hot dog', 'hot dogs', 'taco', 'tacos', "mcdonald's", 'mcdonalds', 'burger king', "wendy's", 'wendys', 'taco bell', 'fast food', 'fried', 'chips', 'milkshake', 'restaurant']
const FRUIT = [...FRUIT_WORDS.map((f) => f.toLowerCase()), 'grape', 'berry', 'berries', 'fruit', 'fruits', 'strawberries', 'cherries', 'peaches', 'pears', 'apples', 'bananas', 'oranges', 'lemons']
const HOME = ['hungry', 'eat', 'eating', 'food', 'snack', 'snacks', 'lunch', 'dinner', 'breakfast', 'meal', 'sandwich', 'thirsty', 'water', 'drink', 'juice', 'milk', 'coffee', 'soda', 'soda pop', 'soup', 'rice', 'egg', 'eggs', 'bread', 'cheese', 'chicken', 'pasta', 'cereal', 'yogurt']
const VEG = ['carrot', 'carrots', 'broccoli', 'vegetable', 'vegetables', 'veggies', 'beans', 'green beans', 'salad', 'corn', 'peas', 'potato', 'potatoes', 'tomato', 'tomatoes', 'cucumber', 'lettuce', 'pepper', 'peppers', 'bell pepper', 'spinach', 'celery', 'onion', 'zucchini', 'calabaza', 'cauliflower']

/** Which Food subgroup a card belongs to, or null when the card is not about food. */
export function foodGroupOf(text: string): FoodGroupId | null {
  const t = text.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  const words = new Set(t.split(' '))
  if (has(words, t, CANDY)) return 'candy'
  if (has(words, t, FAST)) return 'fast'
  if (has(words, t, FRUIT)) return 'fruits'
  if (has(words, t, VEG)) return 'vegetables'
  if (has(words, t, HOME)) return 'home'
  return null
}

export interface FoodItem { id: string; text: string; group: FoodGroupId; pictogram: PictogramId }

const item = (group: FoodGroupId, text: string, pictogram: PictogramId = 'food'): FoodItem => ({ id: `food:${group}:${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, text, group, pictogram })
const fruitPicture = (w: string): PictogramId => (['apple', 'banana', 'orange', 'grapes'].includes(w.toLowerCase()) ? (w.toLowerCase() as PictogramId) : 'food')

/** Starter food cards (virtual: not stored, so they can never clash with a family's own saved cards). */
export const FOOD_ITEMS: FoodItem[] = [
  item('fast', 'Pizza'), item('fast', 'French fries'), item('fast', 'Hamburger'), item('fast', 'Chicken nuggets'), item('fast', 'Hot dog'), item('fast', 'Taco'),
  item('home', 'Sandwich'), item('home', 'Soup'), item('home', 'Rice'), item('home', 'Eggs'),
  item('home', 'Water', 'drink'), item('home', 'Juice', 'drink'), item('home', 'Milk', 'drink'), item('home', 'Coffee', 'drink'), item('home', 'Soda', 'drink'), item('home', 'Soda pop', 'drink'),
  ...FRUIT_WORDS.map((w) => item('fruits', w.charAt(0) + w.slice(1).toLowerCase(), fruitPicture(w))),
  item('vegetables', 'Carrot', 'carrot'), item('vegetables', 'Broccoli', 'broccoli'), item('vegetables', 'Corn'), item('vegetables', 'Peas'), item('vegetables', 'Potato'),
  item('vegetables', 'Tomato'), item('vegetables', 'Cucumber'), item('vegetables', 'Calabaza'), item('vegetables', 'Lettuce'), item('vegetables', 'Bell pepper'), item('vegetables', 'Green beans'),
  item('candy', 'Candy'), item('candy', 'Chocolate'), item('candy', 'Cookie'), item('candy', 'Ice cream'), item('candy', 'Lollipop'), item('candy', 'Gummy bears'),
]

const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** A published shared-library card as a Food card (its category decides the subgroup). */
export interface SharedFoodLike { id: string; word: string; category: string }
export const isFoodGroup = (c: string): c is FoodGroupId => FOOD_GROUPS.some((g) => g.id === c)
const title = (w: string) => w.charAt(0) + w.slice(1).toLowerCase()

/** Cards for one subgroup: the shared library's cards for it, then the starter cards, minus any the family already has saved. */
export function foodItemsFor(group: FoodGroupId, savedTexts: string[] = [], shared: SharedFoodLike[] = []): FoodItem[] {
  const have = new Set(savedTexts.map(same))
  // A shared card for a starter card (Water, Hot dog...) keeps the starter's own picture until it has a photo.
  const starterPictogram = (text: string): PictogramId => FOOD_ITEMS.find((f) => same(f.text) === same(text))?.pictogram ?? 'food'
  const fromShared = shared.filter((c) => c.category === group && !have.has(same(c.word)))
    .map((c) => ({ id: `shared:${c.id}`, text: title(c.word), group, pictogram: starterPictogram(c.word) }))
  const taken = new Set([...have, ...fromShared.map((f) => same(f.text))])
  return [...fromShared, ...FOOD_ITEMS.filter((f) => f.group === group && !taken.has(same(f.text)))]
}
