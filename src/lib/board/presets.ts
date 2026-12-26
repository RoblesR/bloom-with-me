/**
 * Old sentence-style starter phrases (before Dec 26, 2026). They are no longer put on the Talk board: each one now lives as a
 * short-title flashcard inside its matching "I want" / "I feel" section (School under I want to go, Hurt under I feel, ...).
 * Kept only so existing devices can recognise and prune the old copies (see phrases.ts) and so the shared library still knows them.
 */
export const LEGACY_SEED_PHRASES = [
  'Are you hungry?',
  'Are you thirsty?',
  'Do you want some water?',
  'Do you need to go to the restroom?',
  'Do you want to go to McDonald\'s?',
  'Do you want to go to Burger King?',
  'Do you want to go to Wienerschnitzel?',
  'Do you want to go to Raising Cane\'s?',
  'Do you want to go to El Pescador?',
  'Are you tired?',
  'Are you sleepy?',
  'Do you want to play?',
  'Do you want to go outside?',
  'Does something hurt?',
  'Do you need help?',
  'Time to go home.',
  'Time for school.',
  'We are going in the car.',
]

/** Starter board phrases saved on a new Talk board. Empty: the board's cards now come from the "I want" / "I feel" sections. */
export const PRESET_PHRASES: string[] = []
