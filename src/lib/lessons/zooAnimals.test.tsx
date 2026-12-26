import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ZOO_ANIMALS, ZOO_GROUPS } from './zooAnimals'
import { Homework } from '../../pages/Homework'
import { Trace } from '../../pages/Trace'
import { Layout } from '../../components/Layout'
import { MemoryStore, setStore } from '../storage/store'
import { builtInDefinition } from '../cards/definitions'
import { translate } from '../i18n/translations'

vi.mock('../i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()) })
afterEach(() => { cleanup() })

describe('LA Zoo flashcards sections', () => {
  it('groups pets apart from zoo animals: Pets (2), Animals (9), Birds (5), and Reptiles & Amphibians (6)', () => {
    expect(ZOO_GROUPS.map((g) => g.label)).toEqual(['Pets', 'Animals', 'Birds', 'Reptiles & Amphibians'])
    expect(ZOO_ANIMALS).toHaveLength(22)
    expect(ZOO_ANIMALS.filter((a) => a.group === 'pets').map((a) => a.word)).toEqual(['DOG', 'CAT'])
    expect(ZOO_ANIMALS.filter((a) => a.group === 'animals').map((a) => a.word)).toEqual(['GORILLA', 'CHIMPANZEE', 'ORANGUTAN', 'MONKEY', 'TIGER', 'JAGUAR', 'ELEPHANT', 'KANGAROO', 'SLOTH'])
    expect(ZOO_ANIMALS.filter((a) => a.group === 'birds').map((a) => a.word)).toEqual(['PENGUIN', 'FLAMINGO', 'OSTRICH', 'PARROT', 'EAGLE'])
    expect(ZOO_ANIMALS.filter((a) => a.group === 'reptiles')).toHaveLength(6)
    expect(ZOO_ANIMALS.filter((a) => a.group === 'animals').map((a) => a.word)).not.toContain('CAT')
    expect(ZOO_ANIMALS.filter((a) => a.group === 'animals').map((a) => a.word)).not.toContain('DOG')
    for (const a of ZOO_ANIMALS) {
      expect(builtInDefinition(a.word), a.word).toBeTruthy()
      expect(translate(a.word.toLowerCase(), 'es'), a.word).toBeTruthy()
    }
  })

  it('Homework shows Pets, Animals, Birds, and Reptiles & Amphibians sections even when signed out', () => {
    render(<MemoryRouter><Homework /></MemoryRouter>)
    const panel = screen.getByTestId('zoo-panel')
    expect(within(panel).getByRole('list', { name: 'Pets' })).toBeInTheDocument()
    expect(within(panel).getByRole('list', { name: 'Animals' })).toBeInTheDocument()
    expect(within(panel).getByRole('list', { name: 'Birds' })).toBeInTheDocument()
    expect(within(panel).getByRole('list', { name: 'Reptiles & Amphibians' })).toBeInTheDocument()
    expect(within(within(panel).getByRole('list', { name: 'Pets' })).getByRole('listitem', { name: 'dog' })).toBeInTheDocument()
    expect(within(within(panel).getByRole('list', { name: 'Pets' })).getByRole('listitem', { name: 'cat' })).toBeInTheDocument()
    expect(within(within(panel).getByRole('list', { name: 'Animals' })).queryByRole('listitem', { name: 'cat' })).toBeNull()
    expect(within(panel).getByRole('listitem', { name: 'gorilla' })).toBeInTheDocument()
    expect(within(panel).getByRole('listitem', { name: 'elephant' })).toBeInTheDocument()
    expect(within(panel).getByRole('listitem', { name: 'penguin' })).toBeInTheDocument()
    expect(within(panel).getByRole('listitem', { name: 'komodo dragon' })).toBeInTheDocument()
  })

  it('Trace & sign word picker includes Pets, Animals, Birds, and Reptiles & Amphibians optgroups', () => {
    render(<MemoryRouter><Layout nav={[]}><Trace /></Layout></MemoryRouter>)
    const picker = screen.getByLabelText('Pick a word')
    expect(within(picker).getByRole('group', { name: 'Pets' })).toBeInTheDocument()
    expect(within(picker).getByRole('group', { name: 'Animals' })).toBeInTheDocument()
    expect(within(picker).getByRole('group', { name: 'Birds' })).toBeInTheDocument()
    expect(within(picker).getByRole('group', { name: 'Reptiles & Amphibians' })).toBeInTheDocument()
    expect(within(within(picker).getByRole('group', { name: 'Pets' })).getByRole('option', { name: 'DOG' })).toBeInTheDocument()
    expect(within(within(picker).getByRole('group', { name: 'Pets' })).getByRole('option', { name: 'CAT' })).toBeInTheDocument()
  })
})
