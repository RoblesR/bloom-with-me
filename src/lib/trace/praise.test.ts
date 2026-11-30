import { describe, it, expect } from 'vitest'
import { praiseFor } from './praise'

describe('praise', () => {
  it('praises the whole word', () => expect(praiseFor('APPLE')).toBe('You just spelled apple, great job!'))
})
