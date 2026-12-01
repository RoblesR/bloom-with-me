import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from './Layout'
import { SavePhrasePrompt } from './Communicator'
import { listPhrases } from '../lib/phrases/phrases'
import { MemoryStore, setStore } from '../lib/storage/store'

describe('SavePhrasePrompt', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('treats No as the default: auto-dismisses after 10s and focuses No', async () => {
    const onYes = vi.fn()
    const onNo = vi.fn()
    render(<SavePhrasePrompt text="I want to go to the restroom" onYes={onYes} onNo={onNo} />)
    expect(screen.getByTestId('save-phrase-prompt')).toHaveTextContent('Add this to your saved phrases?')
    expect(screen.getByRole('button', { name: 'No' })).toHaveAttribute('data-default', 'no')
    expect(screen.getByRole('button', { name: 'No' })).toHaveFocus()
    await act(async () => { await vi.advanceTimersByTimeAsync(9999) })
    expect(onNo).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(2) })
    expect(onNo).toHaveBeenCalledTimes(1)
    expect(onYes).not.toHaveBeenCalled()
  })

  it('only Yes saves, and No dismisses immediately', () => {
    const onYes = vi.fn()
    const onNo = vi.fn()
    render(<SavePhrasePrompt text="hello" onYes={onYes} onNo={onNo} />)
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(onNo).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    expect(onYes).toHaveBeenCalledTimes(1)
  })
})

describe('typed phrases never auto-save', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setStore(new MemoryStore())
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  async function typeAndSpeak(text: string) {
    fireEvent.click(screen.getByRole('button', { name: /type a phrase/i }))
    const field = screen.getByPlaceholderText(/restroom/i)
    fireEvent.change(field, { target: { value: text } })
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  }

  it('Speak says the phrase and offers Yes/No, but does not add it until Yes', async () => {
    render(<MemoryRouter><Layout nav={[]}><p>home</p></Layout></MemoryRouter>)
    await typeAndSpeak("I want to go to McDonald's")
    const afterSpeak = await listPhrases()
    expect(afterSpeak.some((p) => p.text === "I want to go to McDonald's")).toBe(false)
    expect(screen.getByTestId('save-phrase-prompt')).toBeInTheDocument()
    expect(screen.getByTestId('subject-flashcard')).toHaveTextContent('Restaurant')
    expect(document.querySelector('[data-pictogram="restaurant"]')).toBeTruthy()
    expect(document.querySelector('[data-pictogram="restaurant"]')?.innerHTML ?? '').not.toMatch(/mcdonald|golden arches/i)

    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
    expect((await listPhrases()).some((p) => p.text === "I want to go to McDonald's")).toBe(false)

    await typeAndSpeak("I want to go to McDonald's")
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect((await listPhrases()).some((p) => p.text === "I want to go to McDonald's")).toBe(true)
  })

  it('dismisses the prompt when the adult types again, without saving', async () => {
    render(<MemoryRouter><Layout nav={[]}><p>home</p></Layout></MemoryRouter>)
    await typeAndSpeak('I want to go to the park')
    expect(screen.getByTestId('save-phrase-prompt')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /type a phrase/i }))
    fireEvent.change(screen.getByPlaceholderText(/restroom/i), { target: { value: 'Hi' } })
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
    expect((await listPhrases()).some((p) => p.text === 'I want to go to the park')).toBe(false)
  })
})
