import { describe, expect, it, beforeEach } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import {
  articleFor, defaultWeek, familyWeekKey, fillFrame, getProgress, getWeekPlan,
  lessonTitleOf, markCardDone, moveCard, orgWeekKey, saveFamilyWeek, saveOrgWeek,
} from './lessons'

describe('sentence frames', () => {
  it('adds a or an for food and animals, and the for most places', () => {
    expect(fillFrame('I want to eat ___', 'APPLE', 'food')).toBe('I want to eat an apple')
    expect(fillFrame('I want to eat ___', 'BANANA', 'food')).toBe('I want to eat a banana')
    expect(fillFrame('I see a ___', 'DOG', 'animals')).toBe('I see a dog')
    expect(fillFrame('I want to go to ___', 'PARK', 'places')).toBe('I want to go to the park')
    expect(fillFrame('I want to go to ___', 'SCHOOL', 'places')).toBe('I want to go to school')
    expect(fillFrame('I want to go to ___', 'HOME', 'places')).toBe('I want to go home')
    expect(articleFor('orange', 'food')).toBe('an')
  })

  it('builds the lesson title from the week and subject, not a hardcoded fruits label', () => {
    const week = defaultWeek(1)
    expect(lessonTitleOf(1, week.subjects[0])).toBe('Week 1: Food — Sign & Trace')
    expect(week.subjects.map((s) => s.kind)).toEqual(['food', 'animals', 'places'])
    expect(week.subjects).toHaveLength(3)
  })
})

describe('week plan store', () => {
  beforeEach(() => setStore(new MemoryStore()))

  it('returns the seed week when nothing is saved, then family overrides beat the org template', async () => {
    const seed = await getWeekPlan(1)
    expect(seed.subjects[0].title).toBe('Food')
    expect(seed.subjects[0].cards.some((c) => c.word === 'APPLE')).toBe(true)

    const org = defaultWeek(1)
    org.subjects[0].cards = [org.subjects[0].cards[0]]
    await saveOrgWeek(org)
    const fromOrg = await getWeekPlan(1)
    expect(fromOrg.subjects[0].cards).toHaveLength(1)

    const family = defaultWeek(1)
    family.subjects[0].cards = family.subjects[0].cards.slice(0, 2)
    await saveFamilyWeek(family)
    expect((await getWeekPlan(1)).subjects[0].cards).toHaveLength(2)
  })

  it('records per-child progress and reorders cards', async () => {
    const plan = defaultWeek(1)
    const id = plan.subjects[0].cards[0].id
    const p = await markCardDone('child_1', 1, id)
    expect(p.done).toEqual([id])
    expect((await getProgress('child_1', 1)).done).toEqual([id])
    const moved = moveCard(plan.subjects[0].cards, id, 1)
    expect(moved[1].id).toBe(id)
  })

  it('uses family and public org key names that syncStore already scopes', () => {
    expect(familyWeekKey(1)).toBe('lessons:week:1')
    expect(orgWeekKey(1)).toBe('public:lessons:week:1')
  })
})
