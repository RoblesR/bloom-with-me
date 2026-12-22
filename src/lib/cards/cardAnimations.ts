/**
 * Built-in celebration dance clips (pilot, Dec 21, 2026), per Ricardo: when a child finishes spelling one of these
 * words, the character INSIDE the square flashcard comes alive and does its own celebration dance, instead of the
 * whole card rocking. Each clip is the card itself (640x640, muted, ~4 s) with only the character moving.
 */
export const CARD_DANCE_CLIPS: Readonly<Record<string, string>> = {
  APPLE: '/card-animations/apple-dance.mp4?v=d2',
  PEAS: '/card-animations/peas-dance.mp4?v=d2',
  DOG: '/card-animations/dog-dance.mp4?v=d2',
  CAT: '/card-animations/cat-dance.mp4?v=d2',
  SNAKE: '/card-animations/snake-dance.mp4?v=d2',
}

/** Still square card shown as the video poster (same cache-busting version as the built-in cards). */
export const CARD_DANCE_POSTERS: Readonly<Record<string, string>> = {
  APPLE: '/cards/apple-card.webp?v=sq2',
  PEAS: '/cards/peas-card.webp?v=sq2',
  DOG: '/cards/dog-card.webp?v=sq2',
  CAT: '/cards/cat-card.webp?v=sq2',
  SNAKE: '/cards/snake-card.webp?v=sq2',
}

/** How long a dance clip plays (clips are ~4 s). */
export const CARD_DANCE_MS = 4200

/** Normalized lookup key: letters only, upper case ("Apple!" -> "APPLE"). */
export const cardAnimationKey = (word: string) => word.toUpperCase().replace(/[^A-Z]/g, '')

/** The celebration dance clip for a word, or undefined when the word has none yet. */
export function cardDanceClip(word: string): string | undefined {
  return CARD_DANCE_CLIPS[cardAnimationKey(word)]
}

/** The poster (still card) for a word's dance clip. */
export function cardDancePoster(word: string): string | undefined {
  return CARD_DANCE_POSTERS[cardAnimationKey(word)]
}

export const hasCardDance = (word: string) => !!cardDanceClip(word)
