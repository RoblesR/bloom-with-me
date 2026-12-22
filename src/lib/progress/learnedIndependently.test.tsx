import { beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach } from 'vitest'
import {
  addCustom, buildWordGroups, emptyLearned, filterGroups, learnedCounts, learnedKey, learnedSummary, loadLearned, normalizeLearned,
  parseTypedItems, removeCustom, saveLearned, setChecked,
} from './learnedIndependently'
import { LearnedIndependentlyCard } from '../../components/LearnedIndependentlyCard'
import { scopeOf } from '../cloud/syncedStore'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('learned independently helpers', () => {
  it('checks and unchecks letters, words and signs without duplicates', () => {
    let s = emptyLearned()
    s = setChecked(s, 'letters', 'b', true)
    s = setChecked(s, 'letters', 'B', true)
    s = setChecked(s, 'letters', 'a', true)
    s = setChecked(s, 'letters', 'AB', true) // not a single letter
    expect(s.letters).toEqual(['A', 'B'])
    s = setChecked(s, 'letters', 'B', false)
    expect(s.letters).toEqual(['A'])
    s = setChecked(s, 'words', 'apple', true)
    s = setChecked(s, 'signs', 'A', true)
    s = setChecked(s, 'signs', 'thank you!', true)
    expect(learnedCounts(s)).toEqual({ letters: 1, words: 1, signs: 2 })
  })

  it('adds and removes custom items, and removing clears the check', () => {
    let s = addCustom(emptyLearned(), 'customWords', parseTypedItems('grandma, aunt; 123'))
    expect(s.customWords).toEqual(['GRANDMA', 'AUNT'])
    s = setChecked(s, 'words', 'GRANDMA', true)
    s = removeCustom(s, 'customWords', 'grandma')
    expect(s.customWords).toEqual(['AUNT'])
    expect(s.words).toEqual([])
    s = addCustom(s, 'customSigns', ['please'])
    expect(s.customSigns).toEqual(['PLEASE'])
  })

  it('saves per child and survives reload, keeping children apart', () => {
    const s = setChecked(setChecked(emptyLearned(), 'letters', 'C', true), 'words', 'DOG', true)
    saveLearned('fam-1:c_j', s)
    expect(loadLearned('fam-1:c_j').letters).toEqual(['C'])
    expect(loadLearned('fam-1:c_j').words).toEqual(['DOG'])
    expect(loadLearned('fam-1:c_e')).toEqual(emptyLearned())
    expect(localStorage.getItem(learnedKey('fam-1:c_j'))).toBeTruthy()
  })

  it('never syncs to Supabase: the storage key is device-local', () => {
    expect(scopeOf(learnedKey('fam-1:c_j'))).toBe('local')
  })

  it('repairs bad saved data', () => {
    localStorage.setItem(learnedKey('x'), '{not json')
    expect(loadLearned('x')).toEqual(emptyLearned())
    expect(normalizeLearned({ letters: ['a', 'zz', 3], words: 'nope', signs: ['dog', 'DOG'] })).toMatchObject({ letters: ['A'], words: [], signs: ['DOG'] })
  })

  it('groups built-in words once, practice list first, and filters by search', () => {
    const groups = buildWordGroups({
      practice: ['APPLE', 'Aa', 'GRANDMA'], fruits: ['APPLE', 'BANANA'], vegetables: ['CARROT'],
      animals: ['CAT', 'TIGER'], birds: ['PENGUIN'], reptiles: ['FROG'], farm: ['COW', 'PIG'],
    })
    expect(groups[0]).toEqual({ id: 'practice', label: "My child's practice list", words: ['APPLE', 'GRANDMA'] })
    const all = groups.flatMap((g) => g.words)
    expect(new Set(all).size).toBe(all.length)
    expect(all).toContain('ICECREAM')
    expect(all).not.toContain('Aa')
    expect(filterGroups(groups, 'ice cream').flatMap((g) => g.words)).toEqual(['ICECREAM'])
    expect(filterGroups(groups, 'zzz')).toEqual([])
  })

  it('writes a plain summary', () => {
    const s = setChecked(setChecked(emptyLearned(), 'letters', 'A', true), 'signs', 'B', true)
    const text = learnedSummary('Jayden', s)
    expect(text).toContain('Letters: 1 / 26 learned: A')
    expect(text).toContain('Sign language: 1 learned: sign B')
  })
})

describe('LearnedIndependentlyCard', () => {
  it('checks letters, words and signs with instant save and live counts', () => {
    const { unmount } = render(<LearnedIndependentlyCard childKey="fam-1:c_j" childId="c_j" childName="Jayden" />)
    const summary = screen.getByLabelText("Jayden's learned summary")
    expect(summary).toHaveTextContent('0 / 26 letters learned')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Letter A learned independently' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Letter M learned independently' }))
    expect(summary).toHaveTextContent('2 / 26 letters learned')

    fireEvent.click(screen.getByRole('tab', { name: 'Words' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Word APPLE learned independently' }))
    fireEvent.change(screen.getByLabelText('Add a word to track'), { target: { value: 'grandma' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add word' }))
    const added = screen.getByText('Added by you').parentElement!
    fireEvent.click(within(added).getByRole('checkbox', { name: 'Word GRANDMA learned independently' }))
    expect(summary).toHaveTextContent('2 words learned')

    fireEvent.click(screen.getByRole('tab', { name: 'Sign language' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sign B learned independently' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sign DOG learned independently' }))
    expect(summary).toHaveTextContent('2 signs learned')

    const saved = loadLearned('fam-1:c_j')
    expect(saved.letters).toEqual(['A', 'M'])
    expect(saved.words.sort()).toEqual(['APPLE', 'GRANDMA'])
    expect(saved.signs.sort()).toEqual(['B', 'DOG'])

    unmount()
    render(<LearnedIndependentlyCard childKey="fam-1:c_j" childId="c_j" childName="Jayden" />)
    expect(screen.getByLabelText("Jayden's learned summary")).toHaveTextContent('2 / 26 letters learned')
    expect(screen.getByRole('checkbox', { name: 'Letter A learned independently' })).toBeChecked()

    // another child starts empty
    render(<LearnedIndependentlyCard childKey="fam-1:c_e" childId="c_e" childName="Eva" />)
    expect(screen.getByLabelText("Eva's learned summary")).toHaveTextContent('0 / 26 letters learned')
  })

  it('filters words and can hide the lists', () => {
    render(<LearnedIndependentlyCard childKey="k" childId="c" childName="Eva" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Words' }))
    fireEvent.change(screen.getByLabelText('Find a word'), { target: { value: 'banana' } })
    expect(screen.getByRole('checkbox', { name: 'Word BANANA learned independently' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Word APPLE learned independently' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryByRole('tab', { name: 'Words' })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Eva's learned summary")).toBeInTheDocument()
  })
})
