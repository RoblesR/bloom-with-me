import { getStore } from '../storage/store'
import { bumpCardMedia, mediaVersion, onCardMediaChange } from '../board/cardMedia'
import { photoKey } from '../board/plan'

/**
 * Short, kid-friendly definitions for the vocabulary flashcards, written by hand (no generated text).
 * Grown-ups can add a definition for any other card; it is saved as carddef:<key> (family scope).
 */
export const DEFINITIONS: Record<string, string> = {
  APPLE: 'A round fruit that is red or green and grows on trees. You can eat it raw or cooked.',
  BANANA: 'A long, yellow fruit. You peel it before you eat it.',
  ORANGE: 'A round, orange fruit. It is juicy and a little sweet.',
  GRAPES: 'Small, round fruits that grow in bunches. They can be green or purple.',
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
export const builtInDefinition = (text: string): string | undefined => DEFINITIONS[text.replace(/[^A-Za-z]/g, '').toUpperCase()]
export const getCustomDefinition = (text: string) => getStore().get<string>(definitionKey(text))
export async function setCustomDefinition(text: string, def: string) {
  const clean = def.trim()
  if (clean) await getStore().set(definitionKey(text), clean)
  else await getStore().del(definitionKey(text))
  bumpCardMedia()
}
export { mediaVersion, onCardMediaChange }
