/**
 * Built-in card pictures shipped with the app (public/cards/). Unlike shared photos in Supabase, these load for everyone,
 * including signed-out kids. A grown-up's own picture and a published shared photo for the same word still win over them.
 *
 * DOG: Ricardo's fawn French bulldog puppy in her pink ruffled dress (Dec 21, 2026), turned into a cute 3D-animated cartoon sitting upright and facing forward, on a clean cream card in the
 * same printed-card layout as the produce cards (neon word on top, definition below). The front crop is done by frontPhotoInfo.
 *
 * BLUEBERRY, GRAPES, CARROT, CALABAZA: cute 3D-animated cartoon characters made from Ricardo's produce photos (Dec 21, 2026),
 * on the same theater-stage scene as the other produce cards, in the same printed-card layout. Plurals (and a few other names
 * for the calabaza) find the same picture.
 *
 * WATER: a regular everyday clear plastic recyclable water bottle with a blue twist cap, full of fresh clear water, as a cute
 * 3D-animated cartoon on the same clean warm cream card as DOG (Dec 21, 2026), per Ricardo. The word stays WATER (not "water
 * bottle"). Only the whole word "water" counts, so WATERMELON keeps its own picture.
 *
 * FOOD: sandwich, soup, rice, eggs, hot dog, french fries, pizza, chicken nuggets, hamburger and taco, each a cute
 * 3D-animated cartoon on the same clean warm cream card as WATER and DOG (Dec 21, 2026), per Ricardo. Plurals and short names
 * (egg, fries, nuggets, burger, tacos, sandwiches...) find the same picture. HOT DOG is food: "hot dog" and "hot dogs" find the
 * HOT DOG picture, never the DOG picture.
 *
 * JUICE, MILK: a sunny glass of orange juice with a red-and-white striped straw and an orange slice, and a plain white milk
 * carton beside a glass of creamy milk, cute 3D-animated cartoons on the same clean warm cream card as WATER and DOG
 * (Dec 21, 2026), per Ricardo. Only the whole words count, so MILKSHAKE keeps its own picture.
 */
const DOG = '/cards/dog-card.webp'
const BLUEBERRY = '/cards/blueberry-card.webp'
const GRAPES = '/cards/grapes-card.webp'
const CARROT = '/cards/carrot-card.webp'
const CALABAZA = '/cards/calabaza-card.webp'
const WATER = '/cards/water-card.webp'
const JUICE = '/cards/juice-card.webp'
const MILK = '/cards/milk-card.webp'
const SANDWICH = '/cards/sandwich-card.webp'
const SOUP = '/cards/soup-card.webp'
const RICE = '/cards/rice-card.webp'
const EGGS = '/cards/eggs-card.webp'
const HOTDOG = '/cards/hot-dog-card.webp'
const FRENCHFRIES = '/cards/french-fries-card.webp'
const PIZZA = '/cards/pizza-card.webp'
const CHICKENNUGGETS = '/cards/chicken-nuggets-card.webp'
const HAMBURGER = '/cards/hamburger-card.webp'
const TACO = '/cards/taco-card.webp'

export const BUILTIN_CARD_PHOTOS: Record<string, string> = {
  DOG,
  BLUEBERRY,
  BLUEBERRIES: BLUEBERRY,
  GRAPE: GRAPES,
  GRAPES,
  CARROT,
  CARROTS: CARROT,
  CALABAZA,
  CALABAZAS: CALABAZA,
  WATER,
  JUICE,
  MILK,
  SANDWICH,
  SANDWICHES: SANDWICH,
  SOUP,
  SOUPS: SOUP,
  RICE,
  EGG: EGGS,
  EGGS,
  HOTDOG,
  HOTDOGS: HOTDOG,
  FRENCHFRIES,
  FRENCHFRY: FRENCHFRIES,
  FRIES: FRENCHFRIES,
  FRY: FRENCHFRIES,
  PIZZA,
  PIZZAS: PIZZA,
  CHICKENNUGGETS,
  CHICKENNUGGET: CHICKENNUGGETS,
  NUGGETS: CHICKENNUGGETS,
  NUGGET: CHICKENNUGGETS,
  HAMBURGER,
  HAMBURGERS: HAMBURGER,
  BURGER: HAMBURGER,
  BURGERS: HAMBURGER,
  CHEESEBURGER: HAMBURGER,
  TACO,
  TACOS: TACO,
}

/**
 * Other names that find a built-in picture only when the whole card or phrase is exactly that word, never inside a sentence,
 * so "acorn squash" or a ZUCCHINI card keeps its own picture.
 */
const EXACT_ONLY_ALIASES: Record<string, string> = {
  SQUASH: CALABAZA,
  ZUCCHINI: CALABAZA,
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')

/** The built-in picture for a card whose word is exactly this text ("DOG", "dog", "blueberries"). */
export function builtinPhotoUrl(text: string): string | undefined {
  const key = norm(text)
  return BUILTIN_CARD_PHOTOS[key] ?? EXACT_ONLY_ALIASES[key]
}

/**
 * The built-in picture a phrase is about: the card with the same word, or else the built-in picture whose word appears in the
 * phrase ("I see a dog" -> DOG, "I want grapes" -> GRAPES). "Hot dog" is food, not the animal, so it never picks the DOG picture.
 */
/**
 * Words as they appear in a phrase, for built-in pictures whose card word has a space (HOT DOG, FRENCH FRIES, CHICKEN NUGGETS)
 * or a plural. Longer phrases are tried before the single-word keys, so "hot dog" finds HOT DOG and never DOG.
 */
const PHRASE_WORDS: [string, string][] = [
  ['HOT DOGS', HOTDOG], ['HOT DOG', HOTDOG],
  ['FRENCH FRIES', FRENCHFRIES], ['FRENCH FRY', FRENCHFRIES],
  ['CHICKEN NUGGETS', CHICKENNUGGETS], ['CHICKEN NUGGET', CHICKENNUGGETS],
]

export function builtinPhotoInText(text: string): string | undefined {
  const exact = builtinPhotoUrl(text)
  if (exact) return exact
  let hay = ' ' + text.toUpperCase().replace(/[^A-Z]+/g, ' ').trim() + ' '
  for (const [phrase, url] of PHRASE_WORDS) {
    if (hay.includes(' ' + phrase + ' ')) return url
  }
  // "Hot dog" is food, not the animal, so a leftover hot dog never picks the DOG picture.
  hay = hay.replace(/ HOT DOGS? /g, ' ')
  for (const [word, url] of Object.entries(BUILTIN_CARD_PHOTOS)) if (hay.includes(' ' + word + ' ')) return url
  return undefined
}

const blobs = new Map<string, Promise<Blob | null>>()
/** Download a built-in picture once per session. */
export function builtinPhotoBlob(url: string): Promise<Blob | null> {
  if (!blobs.has(url)) {
    blobs.set(url, (typeof fetch === 'function' ? fetch(url) : Promise.reject(new Error('no fetch')))
      .then((r) => (r.ok ? r.blob() : null))
      .catch(() => null))
  }
  return blobs.get(url)!
}
