/**
 * Los Angeles Zoo flashcards shipped with the app (public/cards/), sorted cleanly into
 * Animals, Birds, and Reptiles & Amphibians. Because their pictures are built in, every kid
 * can browse and practice them even when signed out.
 */
export type ZooGroup = 'animals' | 'birds' | 'reptiles'

export interface ZooAnimalWord {
  word: string
  group: ZooGroup
}

export const ZOO_GROUPS: readonly { id: ZooGroup; label: string }[] = [
  { id: 'animals', label: 'Animals' },
  { id: 'birds', label: 'Birds' },
  { id: 'reptiles', label: 'Reptiles & Amphibians' },
]

export const ZOO_ANIMALS: readonly ZooAnimalWord[] = [
  // Animals (10)
  { word: 'CAT', group: 'animals' },
  { word: 'GORILLA', group: 'animals' },
  { word: 'TIGER', group: 'animals' },
  { word: 'JAGUAR', group: 'animals' },
  { word: 'MONKEY', group: 'animals' },
  { word: 'CHIMPANZEE', group: 'animals' },
  { word: 'ORANGUTAN', group: 'animals' },
  { word: 'KANGAROO', group: 'animals' },
  { word: 'SLOTH', group: 'animals' },
  { word: 'ELEPHANT', group: 'animals' },
  // Birds (5)
  { word: 'PENGUIN', group: 'birds' },
  { word: 'FLAMINGO', group: 'birds' },
  { word: 'OSTRICH', group: 'birds' },
  { word: 'PARROT', group: 'birds' },
  { word: 'EAGLE', group: 'birds' },
  // Reptiles & Amphibians (6)
  { word: 'ALLIGATOR', group: 'reptiles' },
  { word: 'TORTOISE', group: 'reptiles' },
  { word: 'KOMODO DRAGON', group: 'reptiles' },
  { word: 'SNAKE', group: 'reptiles' },
  { word: 'GECKO', group: 'reptiles' },
  { word: 'FROG', group: 'reptiles' },
]

export const ZOO_ANIMAL_WORDS: readonly string[] = ZOO_ANIMALS.map((a) => a.word)
