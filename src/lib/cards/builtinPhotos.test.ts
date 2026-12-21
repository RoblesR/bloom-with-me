import { describe, expect, it } from 'vitest'
import { builtinPhotoInText, builtinPhotoUrl } from './builtinPhotos'

describe('built-in card pictures', () => {
  it('DOG has the built-in Frenchie picture; other words do not', () => {
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoUrl('CAT')).toBeUndefined()
    expect(builtinPhotoUrl('HOT DOG')).toBe('/cards/hot-dog-card.webp')
  })
  it('a Talk board sentence about a dog gets the DOG picture; hot dog gets the HOT DOG picture', () => {
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
    expect(builtinPhotoInText('I want a hot dog')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('hot dogs')).toBe('/cards/hot-dog-card.webp')
    expect(builtinPhotoInText('I want apple')).toBeUndefined()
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
  it('Talk board sentences about the produce get its picture; grapefruit and acorn squash do not', () => {
    expect(builtinPhotoInText('I want blueberries')).toBe('/cards/blueberry-card.webp')
    expect(builtinPhotoInText('I want to eat grapes')).toBe('/cards/grapes-card.webp')
    expect(builtinPhotoInText('I want to eat a carrot')).toBe('/cards/carrot-card.webp')
    expect(builtinPhotoInText('I see a calabaza')).toBe('/cards/calabaza-card.webp')
    expect(builtinPhotoInText('grapefruit')).toBeUndefined()
    expect(builtinPhotoInText('I want acorn squash')).toBeUndefined()
    expect(builtinPhotoInText('I see a dog')).toBe('/cards/dog-card.webp')
  })

  it('WATER has the built-in clear water bottle picture; watermelon does not', () => {
    expect(builtinPhotoUrl('WATER')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoUrl('WATERMELON')).toBeUndefined()
    expect(builtinPhotoUrl('watermelon')).toBeUndefined()
    expect(builtinPhotoUrl('DOG')).toBe('/cards/dog-card.webp')
  })
  it('Talk board sentences about water get the WATER picture, but watermelon does not', () => {
    expect(builtinPhotoInText('Do you want some water?')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('I want water')).toBe('/cards/water-card.webp')
    expect(builtinPhotoInText('watermelon')).toBeUndefined()
    expect(builtinPhotoInText('I want watermelon')).toBeUndefined()
    expect(builtinPhotoInText('Do you want some watermelon?')).toBeUndefined()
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
    expect(builtinPhotoUrl('eggplant')).toBeUndefined()
    expect(builtinPhotoUrl('chicken')).toBeUndefined()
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
    expect(builtinPhotoInText('I want apple')).toBeUndefined()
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
