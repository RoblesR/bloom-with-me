import { getStore } from '../storage/store'
import { bumpCardMedia, mediaVersion, onCardMediaChange } from '../board/cardMedia'
import { photoKey } from '../board/plan'
import { numberDefinition } from '../lessons/numbers'

/**
 * Short, kid-friendly definitions for the vocabulary flashcards, written by hand (no generated text).
 * Grown-ups can add a definition for any other card; it is saved as carddef:<key> (family scope).
 */
export const DEFINITIONS: Record<string, string> = {
  APPLE: 'A round fruit that is red or green and grows on trees. You can eat it raw or cooked.',
  BANANA: 'A long, yellow fruit. You peel it before you eat it.',
  ORANGE: 'A round, orange fruit. It is juicy and a little sweet.',
  GRAPES: 'Small, round fruits that grow in bunches. They can be green or purple.',
  APRICOT: 'A small, soft, orange fruit with a big seed inside.',
  BLUEBERRY: 'A tiny, round, blue fruit. It is sweet and grows on bushes.',
  CHERRY: 'A small, round, red fruit with a stem and a hard seed inside.',
  COCONUT: 'A big, hard, brown fruit that is hairy outside. It has sweet water inside.',
  KIWI: 'A small fruit with fuzzy brown skin and green inside.',
  LEMON: 'A yellow fruit that is very sour. We squeeze it to make lemonade.',
  LIME: 'A small, green fruit that is sour.',
  MANGO: 'A sweet, juicy fruit that is orange and yellow inside.',
  MELON: 'A big, round fruit that is sweet and juicy inside.',
  PAPAYA: 'A long, sweet fruit that is orange inside with little black seeds.',
  PEACH: 'A soft, fuzzy fruit that is orange and pink. It is juicy and sweet.',
  PEAR: 'A fruit that is round at the bottom and thin at the top. It is sweet and juicy.',
  PINEAPPLE: 'A big, spiky fruit with a crown of leaves. It is yellow and sweet inside.',
  PLUM: 'A small, round, purple fruit. It is soft and juicy.',
  RASPBERRY: 'A small, red, bumpy berry. It is sweet and a little sour.',
  STRAWBERRY: 'A red, heart-shaped fruit with tiny seeds on the outside.',
  TANGERINE: 'A small orange fruit that is easy to peel and sweet to eat.',
  WATERMELON: 'A big, green fruit that is red and juicy inside, with black seeds.',
  CARROT: 'A long, orange vegetable that grows under the ground. Rabbits like carrots.',
  BROCCOLI: 'A green vegetable that looks like a tiny tree.',
  DOG: 'A furry pet that barks and wags its tail.',
  CAT: 'A furry pet that purrs and says meow.',
  BIRD: 'An animal with feathers and wings. Most birds can fly.',
  FISH: 'An animal that lives in water and swims with fins.',
  COW: 'A big farm animal that says moo and gives us milk.',
  HORSE: 'A big animal you can ride. It has a long mane.',
  HOME: 'The place where you live with your family.',
  SCHOOL: 'The place where kids go to learn and play with friends.',
  PARK: 'A place outside with grass, trees and swings to play on.',
  STORE: 'A place where people buy food, clothes and toys.',
  RESTROOM: 'The room where you go to use the toilet and wash your hands.',
}

const DEF = 'carddef:'
export const definitionKey = (text: string) => DEF + photoKey(text)
export const builtInDefinition = (text: string): string | undefined => DEFINITIONS[text.replace(/[^A-Za-z]/g, '').toUpperCase()] ?? numberDefinition(text)
export const getCustomDefinition = (text: string) => getStore().get<string>(definitionKey(text))
export async function setCustomDefinition(text: string, def: string) {
  const clean = def.trim()
  if (clean) await getStore().set(definitionKey(text), clean)
  else await getStore().del(definitionKey(text))
  bumpCardMedia()
}
export { mediaVersion, onCardMediaChange }
