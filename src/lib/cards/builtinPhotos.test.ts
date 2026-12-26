import { describe, expect, it } from 'vitest'
import { builtinPhotoInText, builtinPhotoUrl } from './builtinPhotos'

describe('built-in card pictures', () => {
  it('DOG has the built-in Frenchie picture; other words do not', () => {
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('CAT')).toBe('/cards/cat-card.webp')
    expect(builtinPhotoUrl('HOT DOG')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoUrl('SODA POP')).toBe('/cards/soda-pop-card.webp')
    expect(builtinPhotoUrl('SODA')).toBe('/cards/soda-pop-card.webp')
    expect(builtinPhotoInText('I want some soda')).toBe('/cards/soda-pop-card.webp')
  })
  it('a Talk board sentence about a dog gets the DOG picture; hot dog gets the HOT DOG picture', () => {
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoInText('I want a hot dog')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('hot dogs')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('I want apple')).toBe('/cards/apple-card.webp')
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
  it('Talk board sentences about the produce get its picture; grapefruit and acorn squash get their own cards', () => {
    expect(builtinPhotoInText('I want blueberries')).toBe('/cards/blueberry-card.webp')
    expect(builtinPhotoInText('I want to eat grapes')).toBe('/cards/grapes-card.webp')
    expect(builtinPhotoInText('I want to eat a carrot')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoInText('I see a calabaza')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoInText('grapefruit')).toBe('/cards/grapefruit-card.webp')
    expect(builtinPhotoInText('I want acorn squash')).toBe('/cards/acorn-squash-card.webp')
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
  })

  it('WATER has the built-in clear water bottle picture; watermelon gets its own watermelon picture', () => {
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('WATERMELON')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoUrl('watermelon')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
  })
  it('Talk board sentences about water get the WATER picture; watermelon gets the WATERMELON picture', () => {
    expect(builtinPhotoInText('Do you want some water?')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('I want water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('watermelon')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoInText('I want watermelon')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoInText('Do you want some watermelon?')).toBe('/cards/watermelon-card.webp')
  })

  it('the 10 food cards have built-in cartoon pictures, with plurals and short names', () => {
    const food: [string[], string][] = [
      [['SANDWICH', 'sandwich', 'sandwiches'], 'sandwich'],
      [['SOUP', 'soup', 'soups'], 'soup'],
      [['RICE', 'rice'], 'rice'],
      [['EGGS', 'eggs', 'egg'], 'eggs'],
      [['HOT DOG', 'hot dog', 'hot dogs', 'hotdog'], 'hot-dog'],
      [['FRENCH FRIES', 'french fries', 'fries', 'french fry'], 'french-fries'],
      [['PIZZA', 'pizza', 'pizzas'], 'pizza'],
      [['CHICKEN NUGGETS', 'chicken nuggets', 'nuggets', 'nugget', 'chicken nugget'], 'chicken-nuggets'],
      [['HAMBURGER', 'hamburger', 'burgers', 'burger', 'cheeseburger'], 'hamburger'],
      [['TACO', 'taco', 'tacos'], 'taco'],
    ]
    for (const [names, slug] of food) for (const n of names) expect(builtinPhotoUrl(n)).toBe('/cards/' + slug + '-card.webp')
    // HOT DOG is food; DOG is still the puppy.
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('eggplant')).toBe('/cards/eggplant-card.webp')
    expect(builtinPhotoUrl('rutabaga')).toBeUndefined()
    // CHICKEN is now the Farm Animals hen card; chicken nuggets keep their own picture (phrase match runs first).
    expect(builtinPhotoUrl('chicken')).toBe('/cards/chicken-card.webp')
  })
  it('Talk board sentences about the food cards get their picture; hot dog never gets the DOG picture', () => {
    expect(builtinPhotoInText('I want a sandwich')).toBe('/cards/sandwich-card.webp')
    expect(builtinPhotoInText('I want soup')).toBe('/cards/soup-card.webp')
    expect(builtinPhotoInText('I want rice')).toBe('/cards/rice-card.webp')
    expect(builtinPhotoInText('I want eggs')).toBe('/cards/eggs-card.webp')
    expect(builtinPhotoInText('Can I have a hot dog?')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('I want two hot dogs')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('I want french fries')).toBe('/cards/french-fries-card.webp')
    expect(builtinPhotoInText('I want fries')).toBe('/cards/french-fries-card.webp')
    expect(builtinPhotoInText('I want pizza')).toBe('/cards/pizza-card.webp')
    expect(builtinPhotoInText('I want chicken nuggets')).toBe('/cards/chicken-nuggets-card.webp')
    expect(builtinPhotoInText('I want a hamburger')).toBe('/cards/hamburger-card.webp')
    expect(builtinPhotoInText('I want a burger')).toBe('/cards/hamburger-card.webp')
    expect(builtinPhotoInText('I want tacos')).toBe('/cards/taco-card.webp')
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoInText('I want apple')).toBe('/cards/apple-card.webp')
  })

  it('JUICE and MILK have built-in cartoon pictures', () => {
    expect(builtinPhotoUrl('JUICE')).toBe('/cards/juice-card.webp')
    expect(builtinPhotoUrl('juice')).toBe('/cards/juice-card.webp')
    expect(builtinPhotoUrl('MILK')).toBe('/cards/milk-card.webp')
    expect(builtinPhotoUrl('milk')).toBe('/cards/milk-card.webp')
    expect(builtinPhotoUrl('milkshake')).toBeUndefined()
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
  })
  it('Talk board sentences about juice and milk get their picture, but milkshake does not', () => {
    expect(builtinPhotoInText('I want juice')).toBe('/cards/juice-card.webp')
    expect(builtinPhotoInText('Can I have orange juice?')).toBe('/cards/juice-card.webp')
    expect(builtinPhotoInText('I want milk')).toBe('/cards/milk-card.webp')
    expect(builtinPhotoInText('Do you want some milk?')).toBe('/cards/milk-card.webp')
    expect(builtinPhotoInText('milkshake')).toBeUndefined()
    expect(builtinPhotoInText('I want a milkshake')).toBeUndefined()
    expect(builtinPhotoInText('juicy')).toBeUndefined()
  })
})

describe('LA Zoo built-in flashcards (Animals, Birds, Reptiles & Amphibians)', () => {
  const ZOO_CASES: [string, string, string][] = [
    ['GORILLA', 'gorillas', '/cards/gorilla-card.webp'],
    ['TIGER', 'tigers', '/cards/tiger-card.webp'],
    ['JAGUAR', 'jaguars', '/cards/jaguar-card.webp'],
    ['MONKEY', 'monkeys', '/cards/monkey-card.webp'],
    ['CHIMPANZEE', 'chimpanzees', '/cards/chimpanzee-card.webp'],
    ['ORANGUTAN', 'orangutans', '/cards/orangutan-card.webp'],
    ['KANGAROO', 'kangaroos', '/cards/kangaroo-card.webp'],
    ['SLOTH', 'sloths', '/cards/sloth-card.webp'],
    ['ELEPHANT', 'elephants', '/cards/elephant-card.webp'],
    ['CAT', 'cats', '/cards/cat-card.webp'],
    ['PENGUIN', 'penguins', '/cards/penguin-card.webp'],
    ['FLAMINGO', 'flamingos', '/cards/flamingo-card.webp'],
    ['OSTRICH', 'ostriches', '/cards/ostrich-card.webp'],
    ['PARROT', 'parrots', '/cards/parrot-card.webp'],
    ['EAGLE', 'eagles', '/cards/eagle-card.webp'],
    ['ALLIGATOR', 'alligators', '/cards/alligator-card.webp'],
    ['TORTOISE', 'tortoises', '/cards/tortoise-card.webp'],
    ['KOMODO DRAGON', 'komodo dragons', '/cards/komodo-dragon-card.webp'],
    ['SNAKE', 'snakes', '/cards/snake-card.webp'],
    ['GECKO', 'geckos', '/cards/gecko-card.webp'],
    ['FROG', 'frogs', '/cards/frog-card.webp'],
  ]

  it('matches all 19 LA Zoo cards by exact word, plural, and inside a sentence', () => {
    for (const [singular, plural, expected] of ZOO_CASES) {
      expect(builtinPhotoUrl(singular), singular).toBe(expected)
      expect(builtinPhotoUrl(plural), plural).toBe(expected)
      expect(builtinPhotoInText(`I see a ${singular.toLowerCase()}!`), singular).toBe(expected)
    }
  })

  it('keeps gorilla, monkey, chimpanzee, and orangutan distinct and avoids substring false matches', () => {
    expect(builtinPhotoUrl('GORILLA')).not.toBe(builtinPhotoUrl('MONKEY'))
    expect(builtinPhotoUrl('MONKEY')).not.toBe(builtinPhotoUrl('CHIMPANZEE'))
    expect(builtinPhotoUrl('CHIMPANZEE')).not.toBe(builtinPhotoUrl('ORANGUTAN'))
    expect(builtinPhotoInText('I like frogurt')).toBeUndefined()
    expect(builtinPhotoInText('A beagle puppy')).toBeUndefined()
  })
})

describe('fruit built-in flashcards (theater stage)', () => {
  const FRUIT_CASES: [string, string, string][] = [
    ['APRICOT', 'apricots', '/cards/apricot-card.webp'],
    ['CHERRY', 'cherries', '/cards/cherry-card.webp'],
    ['KIWI', 'kiwis', '/cards/kiwi-card.webp'],
    ['MELON', 'melons', '/cards/melon-card.webp'],
    ['PEACH', 'peaches', '/cards/peach-card.webp'],
    ['PLUM', 'plums', '/cards/plum-card.webp'],
    ['RASPBERRY', 'raspberries', '/cards/raspberry-card.webp'],
    ['STRAWBERRY', 'strawberries', '/cards/strawberry-card.webp'],
    ['TANGERINE', 'tangerines', '/cards/tangerine-card.webp'],
    ['WATERMELON', 'watermelons', '/cards/watermelon-card.webp'],
  ]

  it('matches all 10 fruit cards by exact word, plural, and inside a sentence', () => {
    for (const [word, plural, expected] of FRUIT_CASES) {
      expect(builtinPhotoUrl(word), word).toBe(expected)
      expect(builtinPhotoUrl(word.toLowerCase()), word).toBe(expected)
      expect(builtinPhotoUrl(plural), plural).toBe(expected)
      expect(builtinPhotoInText(`I want a ${word.toLowerCase()}`), word).toBe(expected)
      expect(builtinPhotoInText(`I like ${plural}`), plural).toBe(expected)
    }
  })

  it('keeps MELON, WATER and WATERMELON separate', () => {
    expect(builtinPhotoUrl('WATERMELON')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoUrl('watermelons')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoUrl('MELON')).toBe('/cards/melon-card.webp')
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('I want watermelon')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoInText('I want two watermelons')).toBe('/cards/watermelon-card.webp')
    expect(builtinPhotoInText('I want a melon')).toBe('/cards/melon-card.webp')
    expect(builtinPhotoInText('I want water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('cantaloupe')).toBe('/cards/cantaloupe-card.webp')
  })
})

describe('veggie and treat built-in flashcards', () => {
  const CASES: [string, string[], string][] = [
    ['PEAS', ['pea', 'peas'], '/cards/peas-card.webp'],
    ['LETTUCE', ['lettuces'], '/cards/lettuce-card.webp'],
    ['GREEN BEANS', ['green bean', 'green beans'], '/cards/green-beans-card.webp'],
    ['CANDY', ['candies'], '/cards/candy-card.webp'],
    ['CHOCOLATE', ['chocolates'], '/cards/chocolate-card.webp'],
    ['COOKIE', ['cookies'], '/cards/cookie-card.webp'],
    ['ICE CREAM', ['ice cream', 'ice creams'], '/cards/ice-cream-card.webp'],
    ['LOLLIPOP', ['lollipops', 'popsicle'], '/cards/lollipop-card.webp'],
    ['GUMMY BEARS', ['gummy bear', 'gummy bears', 'gummies'], '/cards/gummy-bears-card.webp'],
  ]

  it('matches all 9 veggie and treat cards by exact word and other names', () => {
    for (const [word, others, expected] of CASES) {
      expect(builtinPhotoUrl(word), word).toBe(expected)
      expect(builtinPhotoUrl(word.toLowerCase()), word).toBe(expected)
      for (const o of others) expect(builtinPhotoUrl(o), o).toBe(expected)
    }
  })

  it('Talk board sentences about the veggies and treats get their picture', () => {
    expect(builtinPhotoInText('I want peas')).toBe('/cards/peas-card.webp')
    expect(builtinPhotoInText('I like lettuce')).toBe('/cards/lettuce-card.webp')
    expect(builtinPhotoInText('I want green beans')).toBe('/cards/green-beans-card.webp')
    expect(builtinPhotoInText('I want candy')).toBe('/cards/candy-card.webp')
    expect(builtinPhotoInText('I like chocolate')).toBe('/cards/chocolate-card.webp')
    expect(builtinPhotoInText('I want a cookie')).toBe('/cards/cookie-card.webp')
    expect(builtinPhotoInText('I want ice cream')).toBe('/cards/ice-cream-card.webp')
    expect(builtinPhotoInText('I want a lollipop')).toBe('/cards/lollipop-card.webp')
    expect(builtinPhotoInText('I like gummy bears')).toBe('/cards/gummy-bears-card.webp')
    expect(builtinPhotoInText('beans')).toBeUndefined()
  })
})

describe('shared library produce theater-stage flashcards', () => {
  const PRODUCE: [string, string][] = [
    ['LEMON', 'lemon'], ['COCONUT', 'coconut'], ['BANANA', 'banana'], ['LIME', 'lime'],
    ['MANGO', 'mango'], ['PAPAYA', 'papaya'], ['ORANGE', 'orange'], ['PEAR', 'pear'],
    ['PINEAPPLE', 'pineapple'], ['PLANTAIN', 'plantain'], ['GRAPEFRUIT', 'grapefruit'], ['DRAGON FRUIT', 'dragon-fruit'],
    ['ASPARAGUS', 'asparagus'], ['ARTICHOKE', 'artichoke'], ['ACORN SQUASH', 'acorn-squash'], ['BEETS', 'beets'],
    ['BELL PEPPER', 'bell-pepper'], ['BOK CHOY', 'bok-choy'], ['BROCCOLI', 'broccoli'], ['CILANTRO', 'cilantro'],
    ['CHAYOTE', 'chayote'], ['CABBAGE', 'cabbage'], ['CORN', 'corn'], ['CUCUMBER', 'cucumber'],
    ['EGGPLANT', 'eggplant'], ['GARLIC', 'garlic'], ['JICAMA', 'jicama'], ['JALAPENO', 'jalapeno'],
    ['GREEN ONION', 'green-onion'], ['GINGER', 'ginger'], ['NAPA CABBAGE', 'napa-cabbage'], ['ONION', 'onion'],
    ['POTATO', 'potato'], ['TOMATILLO', 'tomatillo'], ['TURNIP GREENS', 'turnip-greens'], ['TOMATO', 'tomato'],
    ['CANTALOUPE', 'cantaloupe'], ['POMEGRANATE', 'pomegranate'], ['COLLARD GREENS', 'collard-greens'], ['ZUCCHINI', 'zucchini'],
  ]

  it('matches all 40 produce cards by exact word and in sentences', () => {
    for (const [word, slug] of PRODUCE) {
      expect(builtinPhotoUrl(word), word).toBe('/cards/' + slug + '-card.webp')
      expect(builtinPhotoInText('I want ' + word.toLowerCase()), word).toBe('/cards/' + slug + '-card.webp')
    }
    expect(builtinPhotoUrl('jalapeño')).toBe('/cards/jalapeno-card.webp')
    expect(builtinPhotoInText('I want green onion')).toBe('/cards/green-onion-card.webp')
    expect(builtinPhotoInText('I want napa cabbage')).toBe('/cards/napa-cabbage-card.webp')
  })
})

describe('Dec 26 theater-stage flashcards: FISH, BIRD, STORE, PARK, THIRSTY, PLAY', () => {
  const NEW: [string, string, string[]][] = [
    ['FISH', 'fish', ['fishes']],
    ['BIRD', 'bird', ['birds']],
    ['STORE', 'store', ['stores']],
    ['PARK', 'park', ['parks']],
    ['THIRSTY', 'thirsty', []],
    ['PLAY', 'play', []],
  ]
  it('each new card has its own built-in picture, with natural plurals', () => {
    for (const [word, slug, plurals] of NEW) {
      expect(builtinPhotoUrl(word), word).toBe('/cards/' + slug + '-card.webp')
      expect(builtinPhotoUrl(word.toLowerCase()), word).toBe('/cards/' + slug + '-card.webp')
      for (const pl of plurals) expect(builtinPhotoUrl(pl), pl).toBe('/cards/' + slug + '-card.webp')
    }
  })
  it('Talk board sentences find the new pictures', () => {
    expect(builtinPhotoInText('I see a fish')).toBe('/cards/fish-card.webp')
    expect(builtinPhotoInText('I see a bird')).toBe('/cards/bird-card.webp')
    expect(builtinPhotoInText('I want to go to the store')).toBe('/cards/store-card.webp')
    expect(builtinPhotoInText('I want to go to the park')).toBe('/cards/park-card.webp')
    expect(builtinPhotoInText('Are you thirsty?')).toBe('/cards/thirsty-card.webp')
    expect(builtinPhotoInText('I want to play')).toBe('/cards/play-card.webp')
  })
  it('WATER stays the water bottle, and WATERMELON keeps its own picture', () => {
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('I want water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('Do you want some water?')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('WATERMELON')).toBe('/cards/watermelon-card.webp')
  })
})
