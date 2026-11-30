import { describe, it, expect } from 'vitest'
import { coverage, isTraced, praiseFor, precision } from './coverage'

const line = (n: number, y = 50) => Array.from({ length: n }, (_, i) => ({ x: i * 10, y }))

describe('tracing', () => {
  it('measures coverage and precision', () => {
    expect(coverage(line(10), line(10), 5)).toBe(1)
    expect(coverage(line(10), line(5), 5)).toBe(0.5)
    expect(precision(line(10), line(10, 300), 20)).toBe(0)
  })
  it('accepts a close-enough trace and rejects scribbles away from the letter', () => {
    expect(isTraced(line(20), line(20, 60))).toBe(true)
    expect(isTraced(line(20), line(20, 200))).toBe(false)
  })
  it('praises with the word', () => {
    expect(praiseFor('APPLE')).toBe('You just spelled apple, great job!')
  })
})
