import { describe, it, expect } from 'vitest'
import { letterPraise, praiseFor } from './praise'

describe('praise', () => {
  it('praises the whole word', () => expect(praiseFor('APPLE')).toBe('You just spelled apple, great job!'))
  it('praises each letter', () => expect(letterPraise('A')).toBe("Great tracing! That's A."))
})
