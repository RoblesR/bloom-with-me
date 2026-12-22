import { describe, expect, it } from 'vitest'
import { ABC_CAPITALS, abcLetterOf, abcRowSize, groupAbcRows, rowIndexOfLetter } from './abcRows'

describe('ABC letter rows', () => {
  it('4 letters per row on tablet portrait, 5 on tablet landscape, 3 on narrow phones', () => {
    expect(abcRowSize(768, 1024)).toBe(4)
    expect(abcRowSize(820, 1180)).toBe(4)
    expect(abcRowSize(1180, 820)).toBe(5)
    expect(abcRowSize(1024, 768)).toBe(5)
    expect(abcRowSize(390, 844)).toBe(3)
  })
  it('groups A–Z into rows', () => {
    expect(groupAbcRows(ABC_CAPITALS, 5).map((r) => r.join(''))).toEqual(['ABCDE', 'FGHIJ', 'KLMNO', 'PQRST', 'UVWXY', 'Z'])
    expect(groupAbcRows(ABC_CAPITALS, 4).map((r) => r.join(''))).toEqual(['ABCD', 'EFGH', 'IJKL', 'MNOP', 'QRST', 'UVWX', 'YZ'])
  })
  it('maps pairs and letters, and finds the row holding a letter', () => {
    expect(abcLetterOf('Mm')).toBe('M')
    expect(abcLetterOf('q')).toBe('Q')
    expect(abcLetterOf('APPLE')).toBeNull()
    expect(abcLetterOf('Aa')).toBe('A')
    const rows = groupAbcRows(ABC_CAPITALS, 5)
    expect(rows[rowIndexOfLetter(rows, 'M')].join('')).toBe('KLMNO')
  })
})
