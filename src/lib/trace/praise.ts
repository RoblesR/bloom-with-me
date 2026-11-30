export function praiseFor(word: string): string {
  return `You just spelled ${word.toLowerCase()}, great job!`
}

const LETTER_PRAISE = ['Great tracing!', 'Nice job!', 'You did it!', 'Beautiful!']
export function letterPraise(letter: string, i = 0): string {
  return `${LETTER_PRAISE[i % LETTER_PRAISE.length]} That's ${letter}.`
}
