import { describe, expect, it } from 'vitest'
import { parseAssignmentText } from './assignmentText'

describe('text to assignment: pull out the word', () => {
  const cases: [string, string, string][] = [
    ["I want the kids to learn how to say 'thank you' today", 'thank you', 'quoted'],
    ['Please teach the word "banana" this week', 'banana', 'quoted'],
    ['I want the kids to learn how to say thank you today', 'thank you', 'pattern'],
    ['Today we will practice the word mango', 'mango', 'pattern'],
    ['Learn to say please', 'please', 'pattern'],
    ["Let's learn the word watermelon for today", 'watermelon', 'pattern'],
    ['The students should spell kiwi', 'kiwi', 'pattern'],
    ['pineapple', 'pineapple', 'fallback'],
    ['I want the kids to say hello to the class', 'hello', 'pattern'],
  ]
  for (const [input, word, how] of cases) {
    it(`${input}  =>  ${word}`, () => {
      const r = parseAssignmentText(input)
      expect(r.word.toLowerCase()).toBe(word)
      expect(r.how).toBe(how)
    })
  }
  it('says there is nothing to use when it cannot find a word', () => {
    expect(parseAssignmentText('')).toEqual({ word: '', how: 'none' })
    expect(parseAssignmentText('I think it would be really nice if everybody had a wonderful day at school')).toMatchObject({ word: '' })
  })
})
