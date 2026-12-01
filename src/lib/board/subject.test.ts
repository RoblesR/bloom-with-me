import { describe, expect, it } from 'vitest'
import { mainSubject } from './subject'

describe('mainSubject', () => {
  it('picks the last noun-like known word', () => {
    expect(mainSubject('I want to go to the restroom')?.pictogram).toMatch(/^restroom/)
    expect(mainSubject('do you want an apple')?.pictogram).toBe('apple')
    expect(mainSubject('hello there')).toBeNull()
  })

  it('maps brand names like McDonald\'s to a generic restaurant pictogram, never a logo id', () => {
    const hit = mainSubject("I want to go to McDonald's")
    expect(hit?.pictogram).toBe('restaurant')
    expect(hit?.label).toBe('Restaurant')
    expect(hit?.pictogram).not.toMatch(/mcdonald|logo|brand/i)
    expect(mainSubject('Burger King or the park')?.pictogram).toBe('park') // last noun
    expect(mainSubject("Let's go to Burger King")?.pictogram).toBe('restaurant')
  })

  it('uses the child profile for restroom signage', () => {
    expect(mainSubject('bathroom time', 'girl')?.pictogram).toBe('restroom-girl')
    expect(mainSubject('bathroom time', 'boy')?.pictogram).toBe('restroom-boy')
  })
})
