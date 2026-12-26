import type { ChildSex } from '../profile/types'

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
 *
 * LA ZOO ANIMALS, BIRDS, AND REPTILES & AMPHIBIANS (Dec 21, 2026): 19 matching 3D-animated cartoon flashcards in the same
 * clean warm cream card layout as DOG, with gorilla, monkey (with curling tail), chimpanzee (no tail), and orangutan as
 * distinct cards.
 *
 * CAT (Dec 21, 2026): an adorable orange tabby kitten, sitting upright and facing straight forward with a happy smile, as a cute
 * 3D-animated cartoon on the same clean warm cream card as DOG, per Ricardo. The plural CATS finds the same picture.
 *
 * FRUITS (Dec 21, 2026): apricot, cherry, kiwi, melon, peach, plum, raspberry, strawberry, tangerine and watermelon, each a
 * smiling 3D-animated cartoon fruit character with white gloves and sneakers on the same theater stage as BLUEBERRY and
 * GRAPES, in the same printed-card layout, per Ricardo. Plurals (apricots, cherries, kiwis, melons, peaches, plums,
 * raspberries, strawberries, tangerines, watermelons) find the same picture. MELON and WATER never take WATERMELON: only
 * whole words match, so WATERMELON and WATERMELONS get the watermelon picture.
 */
// APPLE and AVOCADO (Dec 21, 2026): matching theater-stage 3D cartoon cards, full square, no definition on the front.
const APPLE = '/cards/apple-card.webp'
const AVOCADO = '/cards/avocado-card.webp'
const DOG = '/cards/dog-card.webp'
const CAT = '/cards/cat-card.webp'
const BLUEBERRY = '/cards/blueberry-card.webp'
const GRAPES = '/cards/grapes-card.webp'
const CARROT = '/cards/carrot-card.webp'
const CALABAZA = '/cards/calabaza-card.webp'
const WATER = '/cards/water-card.webp'
const JUICE = '/cards/juice-card.webp'
const MILK = '/cards/milk-card.webp'
const COFFEE = '/cards/coffee-card.webp'
const SODAPOP = '/cards/soda-pop-card.webp'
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

// Los Angeles Zoo — Animals
const GORILLA = '/cards/gorilla-card.webp'
const TIGER = '/cards/tiger-card.webp'
const JAGUAR = '/cards/jaguar-card.webp'
const MONKEY = '/cards/monkey-card.webp'
const CHIMPANZEE = '/cards/chimpanzee-card.webp'
const ORANGUTAN = '/cards/orangutan-card.webp'
const KANGAROO = '/cards/kangaroo-card.webp'
const SLOTH = '/cards/sloth-card.webp'
const ELEPHANT = '/cards/elephant-card.webp'

// Los Angeles Zoo — Birds
const PENGUIN = '/cards/penguin-card.webp'
const FLAMINGO = '/cards/flamingo-card.webp'
const OSTRICH = '/cards/ostrich-card.webp'
const PARROT = '/cards/parrot-card.webp'
const EAGLE = '/cards/eagle-card.webp'

// Los Angeles Zoo — Reptiles & Amphibians
const ALLIGATOR = '/cards/alligator-card.webp'
const TORTOISE = '/cards/tortoise-card.webp'
const KOMODO_DRAGON = '/cards/komodo-dragon-card.webp'
const SNAKE = '/cards/snake-card.webp'
const GECKO = '/cards/gecko-card.webp'
const FROG = '/cards/frog-card.webp'

// Fruits (theater stage)
const APRICOT = '/cards/apricot-card.webp'
const CHERRY = '/cards/cherry-card.webp'
const KIWI = '/cards/kiwi-card.webp'
const MELON = '/cards/melon-card.webp'
const PEACH = '/cards/peach-card.webp'
const PLUM = '/cards/plum-card.webp'
const RASPBERRY = '/cards/raspberry-card.webp'
const STRAWBERRY = '/cards/strawberry-card.webp'
const TANGERINE = '/cards/tangerine-card.webp'
const WATERMELON = '/cards/watermelon-card.webp'

// MOM and DAD (Dec 21, 2026): default 3D cartoon grown-up mom and dad (dad with a mustache), same printed-card layout as DOG.
// A student's own Mom/Dad photo, when added, is shown instead (see parentPhotos.ts).
const MOM = '/cards/mom-card.webp'

// VEGGIES AND TREATS (Dec 21, 2026): peas, lettuce and green beans, each a smiling 3D-animated cartoon character with white
// gloves and sneakers on the same theater stage as CARROT and the fruit cards; candy, chocolate, cookie, ice cream, lollipop and
// gummy bears, each a cute 3D-animated cartoon on the same warm peach-cream card as WATER and the food cards, per Ricardo.
// Same printed-card layout. Plurals and other names (pea, green bean, candies, cookies, gummy bear, gummies, lollipops,
// popsicle) find the same picture.
const PEAS = '/cards/peas-card.webp'
const LETTUCE = '/cards/lettuce-card.webp'
const GREENBEANS = '/cards/green-beans-card.webp'
const CANDY = '/cards/candy-card.webp'
const CHOCOLATE = '/cards/chocolate-card.webp'
const COOKIE = '/cards/cookie-card.webp'
const ICECREAM = '/cards/ice-cream-card.webp'
const LOLLIPOP = '/cards/lollipop-card.webp'
const GUMMYBEARS = '/cards/gummy-bears-card.webp'
const DAD = '/cards/dad-card.webp'

// FARM ANIMALS (Dec 21, 2026): cow, pig, horse, sheep, chicken, rooster, duck, goat, donkey and turkey, each an adorable
// front-facing 3D-animated cartoon on the same warm peach-cream card as DOG, CAT and ELEPHANT, per Ricardo. Plurals (cows,
// pigs, horses, chickens, roosters, ducks, goats, donkeys, turkeys; sheep stays sheep) find the same picture.
const COW = '/cards/cow-card.webp'
const PIG = '/cards/pig-card.webp'
const HORSE = '/cards/horse-card.webp'
const SHEEP = '/cards/sheep-card.webp'
const CHICKEN = '/cards/chicken-card.webp'
const ROOSTER = '/cards/rooster-card.webp'
const DUCK = '/cards/duck-card.webp'
const GOAT = '/cards/goat-card.webp'
const DONKEY = '/cards/donkey-card.webp'
const TURKEY = '/cards/turkey-card.webp'

// TALK BOARD (Dec 21, 2026): BAND-AID, HURT, CAR, SCHOOL, HOME, TIRED, SLEEPY and HUNGRY, each a cute 3D-animated cartoon on the same
// full-square warm peach-cream card as the Farm Animals, with no definition on the front, per Ricardo. The Talk board starter
// phrases ("Does something hurt?", "We are going in the car.", "Time for school.", "Time to go home.", "Are you tired?", the new
// "Are you sleepy?" and "Are you hungry?") find these pictures because the picture's word appears in the phrase.
const BANDAID = '/cards/band-aid-card.webp'
const HURT = '/cards/hurt-card.webp'
const CAR = '/cards/car-card.webp'
const SCHOOL = '/cards/school-card.webp'
const HOME = '/cards/home-card.webp'
const TIRED = '/cards/tired-card.webp'
const SLEEPY = '/cards/sleepy-card.webp'
const HUNGRY = '/cards/hungry-card.webp'

// FISH, BIRD, STORE, PARK, THIRSTY, PLAY (Dec 26, 2026): matching full-square theater-stage 3D cartoon cards with the cream-and-gold
// frame and rainbow neon title, no definition on the front, per Ricardo. FISH is a smiling fish, BIRD a happy blue bird, STORE a
// smiling little shop, PARK a playground with swings, jungle gym and spider climber, THIRSTY a smiling water cup with a straw, and
// PLAY two little boys tossing a ball. Plurals (fishes, birds, stores, parks) find the same picture. WATER keeps its water bottle.
const FISH = '/cards/fish-card.webp'
const BIRD = '/cards/bird-card.webp'
const STORE = '/cards/store-card.webp'
const PARK = '/cards/park-card.webp'
const THIRSTY = '/cards/thirsty-card.webp'
const PLAY = '/cards/play-card.webp'

// Feelings flashcards — matching 1024x1024 theater-stage 3D cartoon cards (Dec 26, 2026)
const HAPPY = '/cards/happy-card.webp'
const SAD = '/cards/sad-card.webp'
const MAD = '/cards/mad-card.webp'
const ANGRY = '/cards/angry-card.webp'
const SCARED = '/cards/scared-card.webp'
const EXCITED = '/cards/excited-card.webp'
const SICK = '/cards/sick-card.webp'

// Restaurant building flashcards (Dec 26, 2026)
const MCDONALDS = '/cards/mcdonalds-card.webp'
const BURGER_KING = '/cards/burger-king-card.webp'
const WIENERSCHNITZEL = '/cards/wienerschnitzel-card.webp'
const RAISING_CANES = '/cards/raising-canes-card.webp'
const EL_PESCADOR = '/cards/el-pescador-card.webp'


// Shared library produce — theater stage (Dec 21, 2026)
const LEMON = '/cards/lemon-card.webp'
const COCONUT = '/cards/coconut-card.webp'
const BANANA = '/cards/banana-card.webp'
const LIME = '/cards/lime-card.webp'
const MANGO = '/cards/mango-card.webp'
const PAPAYA = '/cards/papaya-card.webp'
const ORANGE = '/cards/orange-card.webp'
const PEAR = '/cards/pear-card.webp'
const PINEAPPLE = '/cards/pineapple-card.webp'
const PLANTAIN = '/cards/plantain-card.webp'
const GRAPEFRUIT = '/cards/grapefruit-card.webp'
const DRAGON_FRUIT = '/cards/dragon-fruit-card.webp'
const CANTALOUPE = '/cards/cantaloupe-card.webp'
const POMEGRANATE = '/cards/pomegranate-card.webp'
const ASPARAGUS = '/cards/asparagus-card.webp'
const ARTICHOKE = '/cards/artichoke-card.webp'
const ACORN_SQUASH = '/cards/acorn-squash-card.webp'
const BEETS = '/cards/beets-card.webp'
const BELL_PEPPER = '/cards/bell-pepper-card.webp'
const BOK_CHOY = '/cards/bok-choy-card.webp'
const BROCCOLI = '/cards/broccoli-card.webp'
const CILANTRO = '/cards/cilantro-card.webp'
const CHAYOTE = '/cards/chayote-card.webp'
const CABBAGE = '/cards/cabbage-card.webp'
const CORN = '/cards/corn-card.webp'
const CUCUMBER = '/cards/cucumber-card.webp'
const EGGPLANT = '/cards/eggplant-card.webp'
const GARLIC = '/cards/garlic-card.webp'
const JICAMA = '/cards/jicama-card.webp'
const JALAPENO = '/cards/jalapeno-card.webp'
const GREEN_ONION = '/cards/green-onion-card.webp'
const GINGER = '/cards/ginger-card.webp'
const NAPA_CABBAGE = '/cards/napa-cabbage-card.webp'
const ONION = '/cards/onion-card.webp'
const POTATO = '/cards/potato-card.webp'
const TOMATILLO = '/cards/tomatillo-card.webp'
const TURNIP_GREENS = '/cards/turnip-greens-card.webp'
const TOMATO = '/cards/tomato-card.webp'
const COLLARD_GREENS = '/cards/collard-greens-card.webp'
const ZUCCHINI = '/cards/zucchini-card.webp'

export const BUILTIN_CARD_PHOTOS: Record<string, string> = {
  APPLE,
  APPLES: APPLE,
  AVOCADO,
  AVOCADOS: AVOCADO,
  DOG,
  CAT,
  CATS: CAT,
  MOM,
  MOMMY: MOM,
  MAMA: MOM,
  MOTHER: MOM,
  DAD,
  DADDY: DAD,
  PAPA: DAD,
  FATHER: DAD,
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
  COFFEE,
  COFFEES: COFFEE,
  SODA: SODAPOP,
  SODAS: SODAPOP,
  SODAPOP,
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
  GORILLA,
  GORILLAS: GORILLA,
  TIGER,
  TIGERS: TIGER,
  JAGUAR,
  JAGUARS: JAGUAR,
  MONKEY,
  MONKEYS: MONKEY,
  CHIMPANZEE,
  CHIMPANZEES: CHIMPANZEE,
  ORANGUTAN,
  ORANGUTANS: ORANGUTAN,
  KANGAROO,
  KANGAROOS: KANGAROO,
  SLOTH,
  SLOTHS: SLOTH,
  ELEPHANT,
  ELEPHANTS: ELEPHANT,
  PENGUIN,
  PENGUINS: PENGUIN,
  FLAMINGO,
  FLAMINGOS: FLAMINGO,
  FLAMINGOES: FLAMINGO,
  OSTRICH,
  OSTRICHES: OSTRICH,
  PARROT,
  PARROTS: PARROT,
  EAGLE,
  EAGLES: EAGLE,
  ALLIGATOR,
  ALLIGATORS: ALLIGATOR,
  TORTOISE,
  TORTOISES: TORTOISE,
  KOMODODRAGON: KOMODO_DRAGON,
  KOMODODRAGONS: KOMODO_DRAGON,
  SNAKE,
  SNAKES: SNAKE,
  GECKO,
  GECKOS: GECKO,
  FROG,
  FROGS: FROG,
  APRICOT,
  APRICOTS: APRICOT,
  CHERRY,
  CHERRIES: CHERRY,
  KIWI,
  KIWIS: KIWI,
  MELON,
  MELONS: MELON,
  PEACH,
  PEACHES: PEACH,
  PLUM,
  PLUMS: PLUM,
  RASPBERRY,
  RASPBERRIES: RASPBERRY,
  STRAWBERRY,
  STRAWBERRIES: STRAWBERRY,
  TANGERINE,
  TANGERINES: TANGERINE,
  WATERMELON,
  WATERMELONS: WATERMELON,
  PEA: PEAS,
  PEAS,
  LETTUCE,
  LETTUCES: LETTUCE,
  GREENBEANS,
  GREENBEAN: GREENBEANS,
  CANDY,
  CANDIES: CANDY,
  CHOCOLATE,
  CHOCOLATES: CHOCOLATE,
  COOKIE,
  COOKIES: COOKIE,
  ICECREAM,
  ICECREAMS: ICECREAM,
  LOLLIPOP,
  LOLLIPOPS: LOLLIPOP,
  GUMMYBEARS,
  GUMMYBEAR: GUMMYBEARS,
  GUMMIES: GUMMYBEARS,
  GUMMY: GUMMYBEARS,
  COW,
  COWS: COW,
  PIG,
  PIGS: PIG,
  HORSE,
  HORSES: HORSE,
  SHEEP,
  CHICKEN,
  CHICKENS: CHICKEN,
  ROOSTER,
  ROOSTERS: ROOSTER,
  DUCK,
  DUCKS: DUCK,
  GOAT,
  GOATS: GOAT,
  DONKEY,
  DONKEYS: DONKEY,
  TURKEY,
  TURKEYS: TURKEY,
  BANDAID,
  BANDAIDS: BANDAID,
  BANDAGE: BANDAID,
  BANDAGES: BANDAID,
  HURT,
  HURTS: HURT,
  CAR,
  CARS: CAR,
  SCHOOL,
  HOME,
  TIRED,
  SLEEPY,
  HAPPY,
  SAD,
  MAD,
  ANGRY,
  SCARED,
  EXCITED,
  SICK,
  MCDONALDS,
  MCDONALD: MCDONALDS,
  DOYOUWANTTOGOTOMCDONALDS: MCDONALDS,
  BURGERKING: BURGER_KING,
  DOYOUWANTTOGOTOBURGERKING: BURGER_KING,
  WIENERSCHNITZEL,
  DOYOUWANTTOGOTOWIENERSCHNITZEL: WIENERSCHNITZEL,
  RAISINGCANES: RAISING_CANES,
  CANES: RAISING_CANES,
  DOYOUWANTTOGOTORAISINGCANES: RAISING_CANES,
  ELPESCADOR: EL_PESCADOR,
  DOYOUWANTTOGOTOELPESCADOR: EL_PESCADOR,
  LEMON,
  LEMONS: LEMON,
  COCONUT,
  COCONUTS: COCONUT,
  BANANA,
  BANANAS: BANANA,
  LIME,
  LIMES: LIME,
  MANGO,
  MANGOS: MANGO,
  MANGOES: MANGO,
  PAPAYA,
  PAPAYAS: PAPAYA,
  ORANGE,
  ORANGES: ORANGE,
  PEAR,
  PEARS: PEAR,
  PINEAPPLE,
  PINEAPPLES: PINEAPPLE,
  PLANTAIN,
  PLANTAINS: PLANTAIN,
  GRAPEFRUIT,
  GRAPEFRUITS: GRAPEFRUIT,
  DRAGONFRUIT: DRAGON_FRUIT,
  DRAGONFRUITS: DRAGON_FRUIT,
  CANTALOUPE,
  CANTALOUPES: CANTALOUPE,
  POMEGRANATE,
  POMEGRANATES: POMEGRANATE,
  ASPARAGUS,
  ARTICHOKE,
  ARTICHOKES: ARTICHOKE,
  ACORNSQUASH: ACORN_SQUASH,
  ACORNSQUASHES: ACORN_SQUASH,
  BEET: BEETS,
  BEETS,
  BELLPEPPER: BELL_PEPPER,
  BELLPEPPERS: BELL_PEPPER,
  BOKCHOY: BOK_CHOY,
  BROCCOLI,
  CILANTRO,
  CHAYOTE,
  CHAYOTES: CHAYOTE,
  CABBAGE,
  CABBAGES: CABBAGE,
  CORN,
  CUCUMBER,
  CUCUMBERS: CUCUMBER,
  EGGPLANT,
  EGGPLANTS: EGGPLANT,
  GARLIC,
  JICAMA,
  JICAMAS: JICAMA,
  JALAPENO,
  JALAPENOS: JALAPENO,
  GREENONION: GREEN_ONION,
  GREENONIONS: GREEN_ONION,
  GINGER,
  NAPACABBAGE: NAPA_CABBAGE,
  NAPACABBAGES: NAPA_CABBAGE,
  ONION,
  ONIONS: ONION,
  POTATO,
  POTATOES: POTATO,
  TOMATILLO,
  TOMATILLOS: TOMATILLO,
  TURNIPGREEN: TURNIP_GREENS,
  TURNIPGREENS: TURNIP_GREENS,
  TOMATO,
  TOMATOES: TOMATO,
  COLLARDGREEN: COLLARD_GREENS,
  COLLARDGREENS: COLLARD_GREENS,
  ZUCCHINI,
  ZUCCHINIS: ZUCCHINI,
  HUNGRY,
  FISH,
  FISHES: FISH,
  BIRD,
  BIRDS: BIRD,
  STORE,
  STORES: STORE,
  PARK,
  PARKS: PARK,
  THIRSTY,
  PLAY,
}

/**
 * Other names that find a built-in picture only when the whole card or phrase is exactly that word, never inside a sentence,
 * so "acorn squash" or a ZUCCHINI card keeps its own picture.
 */
const EXACT_ONLY_ALIASES: Record<string, string> = {
  SQUASH: CALABAZA,
  CHIMP: CHIMPANZEE,
  MACAW: PARROT,
  GATOR: ALLIGATOR,
  POPSICLE: LOLLIPOP,
  POPSICLES: LOLLIPOP,
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '')

/** Restroom card art follows the viewer: a child in kid mode gets their own sign; everyone else gets both figures. */
const RESTROOM_WORDS = new Set(['RESTROOM', 'RESTROOMS', 'BATHROOM', 'BATHROOMS', 'POTTY', 'TOILET', 'WASHROOM', 'PEE', 'POOP'])
export function restroomCardUrl(text: string, sex?: ChildSex | null): string | undefined {
  const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/)
  if (!words.some((w) => RESTROOM_WORDS.has(w))) return undefined
  if (sex === 'boy') return '/cards/restroom-boy-card.webp'
  if (sex === 'girl') return '/cards/restroom-girl-card.webp'
  return '/cards/restroom-any-card.webp'
}

/** The built-in picture for a card whose word is exactly this text ("DOG", "dog", "blueberries", "Komodo dragon"). */
export function builtinPhotoUrl(text: string, sex?: ChildSex | null): string | undefined {
  const key = norm(text)
  if (RESTROOM_WORDS.has(key)) return restroomCardUrl(text, sex)
  return BUILTIN_CARD_PHOTOS[key] ?? EXACT_ONLY_ALIASES[key]
}

/**
 * Words as they appear in a phrase, for built-in pictures whose card word has a space (HOT DOG, FRENCH FRIES, CHICKEN NUGGETS,
 * KOMODO DRAGON, GREEN BEANS, GUMMY BEARS, ICE CREAM) or a plural. Longer phrases are tried before the single-word keys, so "hot dog" finds HOT DOG and never DOG.
 */
const PHRASE_WORDS: [string, string][] = [
  ['HOT DOGS', HOTDOG], ['HOT DOG', HOTDOG],
  ['FRENCH FRIES', FRENCHFRIES], ['FRENCH FRY', FRENCHFRIES],
  ['CHICKEN NUGGETS', CHICKENNUGGETS], ['CHICKEN NUGGET', CHICKENNUGGETS],
  ['KOMODO DRAGONS', KOMODO_DRAGON], ['KOMODO DRAGON', KOMODO_DRAGON],
  ['GREEN BEANS', GREENBEANS], ['GREEN BEAN', GREENBEANS],
  ['GUMMY BEARS', GUMMYBEARS], ['GUMMY BEAR', GUMMYBEARS],
  ['ICE CREAMS', ICECREAM], ['ICE CREAM', ICECREAM],
  ['SODA POPS', SODAPOP], ['SODA POP', SODAPOP],
  ['BAND AIDS', BANDAID], ['BAND AID', BANDAID],
  ['DRAGON FRUITS', DRAGON_FRUIT], ['DRAGON FRUIT', DRAGON_FRUIT],
  ['ACORN SQUASHES', ACORN_SQUASH], ['ACORN SQUASH', ACORN_SQUASH],
  ['BELL PEPPERS', BELL_PEPPER], ['BELL PEPPER', BELL_PEPPER],
  ['BOK CHOY', BOK_CHOY],
  ['GREEN ONIONS', GREEN_ONION], ['GREEN ONION', GREEN_ONION],
  ['NAPA CABBAGES', NAPA_CABBAGE], ['NAPA CABBAGE', NAPA_CABBAGE],
  ['TURNIP GREENS', TURNIP_GREENS], ['TURNIP GREEN', TURNIP_GREENS],
  ['COLLARD GREENS', COLLARD_GREENS], ['COLLARD GREEN', COLLARD_GREENS],
  // SLEEPY before TIRED so a phrase that says both shows SLEEPY.
  ['SLEEPY', SLEEPY],
  ['MCDONALDS', MCDONALDS],
  ['MCDONALD', MCDONALDS],
  ['BURGER KING', BURGER_KING],
  ['WIENERSCHNITZEL', WIENERSCHNITZEL],
  ['RAISING CANE', RAISING_CANES],
  ['CANES', RAISING_CANES],
  ['EL PESCADOR', EL_PESCADOR],
]

/**
 * The built-in picture a phrase is about: the card with the same word, or else the built-in picture whose word appears in the
 * phrase ("I see a dog" -> DOG, "I want grapes" -> GRAPES, "I see a Komodo dragon" -> KOMODO DRAGON). "Hot dog" is food, not
 * the animal, so it picks HOT DOG and never DOG.
 */
export function builtinPhotoInText(text: string, sex?: ChildSex | null): string | undefined {
  const restroom = restroomCardUrl(text, sex)
  if (restroom) return restroom
  const exact = builtinPhotoUrl(text)
  if (exact) return exact
  let hay = ' ' + text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim() + ' '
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
    blobs.set(url, (typeof fetch === 'function' ? fetch(url + (url.includes('?') ? '&' : '?') + 'v=sq3') : Promise.reject(new Error('no fetch')))
      .then((r) => (r.ok ? r.blob() : null))
      .catch(() => null))
  }
  return blobs.get(url)!
}
