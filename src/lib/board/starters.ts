import { FOOD_GROUPS, FOOD_ITEMS, foodGroupOf, isFoodGroup, type FoodGroupId } from './foodGroups'

/** The Talk board starters. Each one owns its own flashcards; a card lives in exactly one section. */
export const I_WANT_STARTERS = [
  { id: 'want', label: 'I want', prefix: 'I want', placeholder: 'Add an item (e.g. blanket, toy)' },
  { id: 'eat', label: 'I want to eat', prefix: 'I want to eat', placeholder: 'Add a favorite food' },
  { id: 'drink', label: 'I want to drink', prefix: 'I want to drink', placeholder: 'Add a favorite drink' },
  { id: 'watch', label: 'I want to watch', prefix: 'I want to watch', placeholder: 'Add a favorite show (e.g. Tom and Jerry)' },
  { id: 'see', label: 'I want to see', prefix: 'I want to see', placeholder: 'Add a person or pet (e.g. Grandma, Dog)' },
  { id: 'play', label: 'I want to play', prefix: 'I want to play', placeholder: 'Add a game or toy' },
  { id: 'go', label: 'I want to go', prefix: 'I want to go to', placeholder: 'Add a place (e.g. playground, library)' },
  { id: 'feel', label: 'I feel', prefix: 'I feel', placeholder: 'Add a feeling (e.g. nervous, proud, overwhelmed)' },
] as const

export type StarterId = (typeof I_WANT_STARTERS)[number]['id']

export const FEELINGS = ['Happy', 'Sad', 'Mad', 'Angry', 'Tired', 'Sleepy', 'Hungry', 'Thirsty', 'Scared', 'Excited', 'Sick', 'Hurt']
export const PLACES = ['Park', 'Store', 'School', 'Home', 'Outside', 'Restroom', "McDonald's", 'Burger King', 'Wienerschnitzel', "Raising Cane's", 'El Pescador']
export const DRINKS = ['Water', 'Milk', 'Juice', 'Soda Pop']

export const DEFAULT_STARTER_ITEMS: Partial<Record<StarterId, string[]>> = {
  want: ['Help'],
  drink: DRINKS,
  play: ['Play'],
  go: PLACES,
  feel: FEELINGS,
}

/** Compare card words ignoring case, punctuation and spaces ("Raising Cane's" = "raising canes"). */
export const cardKey = (t: string) => t.toLowerCase().replace(/['\u2018\u2019]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const DRINK_KEYS = new Set(['water', 'milk', 'juice', 'soda', 'soda pop', 'coffee', 'tea', 'lemonade', 'hot chocolate', 'chocolate milk'])
export const isDrinkWord = (t: string) => DRINK_KEYS.has(cardKey(t)) || FOOD_ITEMS.some((f) => f.pictogram === 'drink' && cardKey(f.text) === cardKey(t))

/** "Soda" is always shown as "Soda Pop". */
export const displayCardTitle = (t: string) => (['soda', 'sodas', 'soda pop'].includes(cardKey(t)) ? 'Soda Pop' : t.trim())

const PLACE_KEYS = new Set([...PLACES, 'playground', 'library', 'restaurant', 'beach', 'zoo'].map(cardKey))
const FEELING_KEYS = new Set(FEELINGS.map(cardKey))

/**
 * Which starter section a saved or shared card belongs to, or null when it is not a section card
 * (then it stays in the "More cards" list, spoken exactly as written).
 */
export function sectionForCard(text: string, sharedCategory?: string): StarterId | null {
  const k = cardKey(text)
  if (!k) return null
  // Only short card titles live in a section; a grown-up's own sentence ("I want juice please") stays in "More cards" as written.
  if (/[?.!]/.test(text.trim()) || k.split(' ').length > 3) return null
  if (FEELING_KEYS.has(k)) return 'feel'
  if (PLACE_KEYS.has(k)) return 'go'
  if (k === 'play') return 'play'
  // Car is no longer a default, but a grown-up can still add their own Car card here.
  if (k === 'help' || k === 'car') return 'want'
  if (isDrinkWord(text)) return 'drink'
  if (sharedCategory && isFoodGroup(sharedCategory)) return 'eat'
  if (foodGroupOf(text)) return 'eat'
  return null
}

/** Food-group filter pills inside "I want to eat" (drinks are never food here). */
export const EAT_GROUPS: { id: FoodGroupId; label: string }[] = FOOD_GROUPS

const MASS_NOUNS = new Set([
  'water', 'milk', 'juice', 'soda', 'soda pop', 'coffee', 'rice', 'pasta',
  'bread', 'cheese', 'soup', 'cereal', 'ice cream', 'candy', 'peas', 'grapes',
  'broccoli', 'corn', 'lettuce', 'spinach', 'pizza', 'chicken', 'fish', 'fruit', 'food', 'help',
])

const GO_NO_ARTICLE = new Set(['home', 'outside'])
const GO_NO_THE = new Set(['school'])
const RESTAURANTS = new Set(["mcdonald's", 'mcdonalds', 'burger king', 'wienerschnitzel', "raising cane's", 'raising canes', 'el pescador'])

/** Join a starter with one of ITS OWN cards into the sentence that is spoken and shown. */
export function combineStarterWithCard(prefix: string, cardText: string): string {
  const clean = displayCardTitle(cardText)
  if (!clean) return prefix
  const lower = clean.toLowerCase()
  if (prefix === 'I want to go to') {
    if (GO_NO_ARTICLE.has(lower)) return `I want to go ${lower}`
    if (GO_NO_THE.has(lower)) return `I want to go to ${lower}`
    if (RESTAURANTS.has(lower) || /^[A-Z]/.test(clean) && /[A-Z]/.test(clean.slice(1))) return `I want to go to ${clean}`
    if (/[?.!]$/.test(clean) || clean.split(/\s+/).length > 3) return clean
    return `I want to go to the ${lower}`
  }
  if (/[?.!]$/.test(clean) || clean.split(/\s+/).length > 2) return clean
  if (prefix === 'I feel') return `I feel ${lower}`
  if (prefix === 'I want to play') return lower === 'play' ? 'I want to play' : `I want to play ${clean}`
  if (prefix === 'I want to watch' || prefix === 'I want to see') return `${prefix} ${clean}`
  if (MASS_NOUNS.has(lower) || lower.endsWith('s')) return `${prefix} ${lower}`
  const article = /^[aeiou]/i.test(lower) ? 'an' : 'a'
  return `${prefix} ${article} ${lower}`
}
