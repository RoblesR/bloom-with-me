import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TextToAssignment } from './TextToAssignment'
import { Sideboard } from './Sideboard'
import { CustomWordDialog } from './CustomWordDialog'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { listCustomWords } from '../lib/lessons/customWords'
import { getDaySet } from '../lib/lessons/daily'
import { translate } from '../lib/i18n/translations'

const mia = { id: 'kid1', parentId: 't1', name: 'Mia', sex: 'girl', createdAt: 1 } as ChildProfile
const teacherSession: SessionValue = { parent: { id: 't1', email: 't@school.org', createdAt: 1 } as SessionValue['parent'], setParent: () => {}, isAdmin: false, isTeacher: true, signOut: async () => {} }
const wrap = (ui: React.ReactNode, session: SessionValue = teacherSession) => render(
  <MemoryRouter><SessionContext.Provider value={session}><CurrentChildContext.Provider value={{ child: mia, setChild: () => {} }}>{ui}</CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); setGrownUpMode(false) })
afterEach(() => { cleanup(); setGrownUpMode(false) })

async function answerGate() {
  const q = (await screen.findByText(/what is \d+ × \d+\?/)).textContent!
  const [, a, b] = /what is (\d+) × (\d+)\?/.exec(q)!
  fireEvent.change(screen.getByLabelText('Answer'), { target: { value: String(Number(a) * Number(b)) } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('Text to assignment', () => {
  it('shows the extracted word for the teacher to confirm or edit, then creates the custom word (English + Spanish) after the grown-up check', async () => {
    wrap(<TextToAssignment />)
    fireEvent.change(screen.getByTestId('tta-input'), { target: { value: "I want the kids to learn how to say 'thank you' today" } })
    fireEvent.click(screen.getByRole('button', { name: 'Make assignment' }))
    const word = await screen.findByTestId('cw-word') as HTMLInputElement
    expect(word.value).toBe('thank you') // extracted, still editable
    expect((screen.getByTestId('cw-es') as HTMLInputElement).value).toBe('gracias') // a Spanish name we already know
    fireEvent.change(word, { target: { value: 'thank you very much' } })
    fireEvent.change(screen.getByTestId('cw-def'), { target: { value: 'What we say to be kind.' } })
    expect(await listCustomWords()).toHaveLength(0) // nothing is saved before confirming
    fireEvent.click(screen.getByRole('button', { name: 'Create word' }))
    await answerGate()
    await screen.findByTestId('custom-word-added')
    const made = await listCustomWords()
    expect(made.map((c) => c.word)).toEqual(['THANK YOU VERY MUCH'])
    expect(made[0].definition).toBe('What we say to be kind.')
    expect(screen.getByTestId('custom-word-added')).toHaveTextContent('sign video coming soon') // no sign is generated
    fireEvent.click(screen.getByRole('button', { name: 'Add to today’s words' }))
    await waitFor(async () => expect((await getDaySet('kid1')).words[0]).toBe('THANK YOU VERY MUCH'))
  })
  it('says so when no word can be found, and does not open anything', async () => {
    wrap(<TextToAssignment />)
    fireEvent.change(screen.getByTestId('tta-input'), { target: { value: 'I think it would be really nice if everybody had a wonderful day at school' } })
    fireEvent.click(screen.getByRole('button', { name: 'Make assignment' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not find the word')
    expect(screen.queryByTestId('custom-word-dialog')).toBeNull()
  })
  it('is only in the Talk board side keyboard for grown-up accounts, never for kids', () => {
    const { unmount } = wrap(<Sideboard onSubmit={() => {}} />)
    expect(screen.getByTestId('text-to-assignment')).toBeInTheDocument()
    unmount()
    wrap(<Sideboard onSubmit={() => {}} />, { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} })
    expect(screen.queryByTestId('text-to-assignment')).toBeNull()
  })
})

describe('custom word form', () => {
  it('creates a word with an optional Spanish name and picture; it is a card students can trace', async () => {
    setGrownUpMode(true) // edit mode already on: no extra question
    wrap(<CustomWordDialog onClose={() => {}} />)
    fireEvent.change(screen.getByTestId('cw-word'), { target: { value: 'zebra' } })
    fireEvent.change(screen.getByTestId('cw-es'), { target: { value: 'cebra' } })
    // A definition is required for a word we have none for (the back of the card must never be blank).
    expect(screen.getByRole('button', { name: 'Create word' })).toBeDisabled()
    fireEvent.change(screen.getByTestId('cw-def'), { target: { value: 'A zebra is a horse-like animal with black and white stripes.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create word' }))
    await screen.findByTestId('custom-word-added')
    expect((await listCustomWords())[0]).toMatchObject({ word: 'ZEBRA', es: 'cebra', definition: 'A zebra is a horse-like animal with black and white stripes.' })
    expect(translate('zebra', 'es')).toBe('cebra')
  })
  it('the camera button comes before the library button', () => {
    wrap(<CustomWordDialog onClose={() => {}} />)
    const names = screen.getAllByRole('button').map((b) => b.textContent)
    expect(names.indexOf('Take a photo')).toBeGreaterThan(-1)
    expect(names.indexOf('Take a photo')).toBeLessThan(names.indexOf('Choose a picture'))
  })
})
