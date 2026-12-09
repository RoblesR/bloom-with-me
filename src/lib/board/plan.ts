import type { ChildSex } from '../profile/types'
import { parseChoices } from './choices'
import { pictogramFor, type PictogramId } from './concepts'
import { namedPlace, placeFor, type PlaceInfo } from './places'

export interface PictureCard {
  label: string
  pictogram: PictogramId
  /** Key used to look up a parent-uploaded photo for this label. */
  photoKey: string
  /** Set when the phrase names a place: an original stand-in badge is shown (a grown-up's photo still wins). */
  place?: PlaceInfo
  /** Older photo key for this card, so photos saved before place badges still show. */
  legacyPhotoKey?: string
}

export type PicturePlan =
  | { kind: 'single'; card: PictureCard }
  | { kind: 'choices'; prompt: string; cards: PictureCard[] }

export interface OutputPlan {
  phrase: string
  /** Channel 1: spoken voice. */
  speech: string
  /** Channel 2: the phrase the sign panel resolves into gloss clips. */
  signText: string
  /** Channel 3: main picture(s). */
  picture: PicturePlan
  /** Yes/no answer cards for plain questions with no choices. */
  answerCards: boolean
}

/** A picture attached to this exact phrase (place phrases share one picture per place instead). Falls back to the old per-concept picture. */
export const phrasePhotoKey = (phrase: string): string => `phrase-${photoKey(phrase)}`

export function photoKey(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/** Capitalized names ("Burger King", "Rosa's Tacos") are places the parent named: show a labeled place card. */
export function isProperName(label: string): boolean {
  return /^[A-Z]/.test(label.trim())
}

function optionPictogram(label: string, sex?: ChildSex | null): PictogramId {
  return isProperName(label) ? 'place' : pictogramFor(label, sex, 'place')
}

/** Pure planner for the triple-channel output. Every phrase gets all three channels. */
export function planOutput(phrase: string, sex?: ChildSex | null): OutputPlan {
  const p = phrase.trim()
  const choice = parseChoices(p)
  if (choice) {
    return {
      phrase: p,
      speech: p,
      signText: p,
      picture: {
        kind: 'choices',
        prompt: choice.prompt,
        cards: choice.options.map((label) => ({ label, pictogram: optionPictogram(label, sex), photoKey: photoKey(label), ...(isProperName(label) || placeFor(label) ? { place: namedPlace(label) } : {}) })),
      },
      answerCards: false,
    }
  }
  const pictogram = pictogramFor(p, sex, 'talk')
  const place = placeFor(p)
  if (place) {
    return {
      phrase: p, speech: p, signText: p,
      picture: { kind: 'single', card: { label: p, pictogram, photoKey: photoKey(place.name), legacyPhotoKey: photoKey(pictogram), place } },
      answerCards: p.endsWith('?'),
    }
  }
  return {
    phrase: p,
    speech: p,
    signText: p,
    picture: { kind: 'single', card: { label: p, pictogram, photoKey: phrasePhotoKey(p), legacyPhotoKey: photoKey(pictogram) } },
    answerCards: p.endsWith('?'),
  }
}
