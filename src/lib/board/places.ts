/**
 * Original stand-in pictures for places named in a phrase ("I want to go to McDonald's").
 * NEVER a real logo or trademark: just a colored rounded badge with a generic icon (burger, pizza, park,
 * store, ...), the place's first letter and its name as plain text. A grown-up's own photo (Grown-up mode)
 * always replaces it, keyed by the place's photo key.
 */
export type PlaceIcon = 'burger' | 'pizza' | 'restaurant' | 'cafe' | 'park' | 'store'

export interface PlaceInfo {
  /** Shown as text under the badge. */
  name: string
  icon: PlaceIcon
  /** First letter of the name, shown on the badge. */
  letter: string
  /** Badge color (never a brand's colors pairing). */
  color: string
}

interface PlaceEntry { keys: string[]; name: string; icon: PlaceIcon }

/** Editable table. Keys are lowercase with apostrophes removed. */
export const PLACES: PlaceEntry[] = [
  { keys: ['mcdonalds', 'mcdonald'], name: "McDonald's", icon: 'burger' },
  { keys: ['burger king'], name: 'Burger King', icon: 'burger' },
  { keys: ['wendys'], name: "Wendy's", icon: 'burger' },
  { keys: ['taco bell'], name: 'Taco Bell', icon: 'restaurant' },
  { keys: ['pizza place', 'pizzeria', 'pizza hut'], name: 'Pizza place', icon: 'pizza' },
  { keys: ['restaurant', 'diner', 'fast food'], name: 'Restaurant', icon: 'restaurant' },
  { keys: ['cafe', 'café', 'coffee shop'], name: 'Cafe', icon: 'cafe' },
  { keys: ['park', 'playground'], name: 'Park', icon: 'park' },
  { keys: ['store', 'shop', 'market', 'grocery store'], name: 'Store', icon: 'store' },
]

const PALETTE = ['#2F6B4F', '#3B6EA5', '#7B4F9E', '#A85F1E', '#2A8C8C', '#8A4B6B']
const colorFor = (name: string) => PALETTE[[...name.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length]
const normalize = (t: string) => ` ${t.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9é ]/g, ' ').replace(/\s+/g, ' ').trim()} `

const info = (name: string, icon: PlaceIcon): PlaceInfo => ({ name, icon, letter: name.trim().charAt(0).toUpperCase(), color: colorFor(name) })

/** The place a phrase names (the last one mentioned), or null when it names none. */
export function placeFor(phrase: string): PlaceInfo | null {
  const n = normalize(phrase)
  let best: { at: number; len: number; e: PlaceEntry } | null = null
  for (const e of PLACES) {
    for (const k of e.keys) {
      const at = n.lastIndexOf(` ${k} `)
      if (at >= 0 && (!best || at > best.at || (at === best.at && k.length > best.len))) best = { at, len: k.length, e }
    }
  }
  return best ? info(best.e.name, best.e.icon) : null
}

/** A capitalized name a grown-up typed ("Rosa's Tacos") that is not in the table still gets a letter badge. */
export function namedPlace(label: string): PlaceInfo {
  return placeFor(label) ?? info(label.trim(), 'store')
}
