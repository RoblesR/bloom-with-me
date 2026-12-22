import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CardDance } from './CardDance'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { traceLetter } from '../test/traceLetter'
import type { SignSource } from '../lib/sign/signSource'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))

const source: SignSource = { id: 'test', resolve: async () => null, list: async () => [] }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: true })) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('CardDance', () => {
  it('renders nothing for a word without a dance clip', () => {
    const { container } = render(<CardDance word="cow" trigger={1} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('plays the muted inline clip over the card when triggered, then goes back to the still card', () => {
    const { rerender } = render(<CardDance word="snake" trigger={0} />)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    rerender(<CardDance word="snake" trigger={1} />)
    const v = screen.getByTestId('card-dance-video') as HTMLVideoElement
    expect(v.getAttribute('src')).toBe('/card-animations/snake-dance.mp4?v=d2')
    expect(v.getAttribute('poster')).toBe('/cards/snake-card.webp?v=sq2')
    expect(v.muted).toBe(true)
    expect(v).toHaveAttribute('playsinline')
    expect(v).toHaveAttribute('loop')
  })
  it('the tiny Dance! button replays the dance', async () => {
    render(<CardDance word="cat" trigger={0} />)
    fireEvent.click(screen.getByTestId('card-dance-replay'))
    expect(screen.getByTestId('card-dance-video')).toBeInTheDocument()
    await tick(4300)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /dance/i }))
    expect(screen.getByTestId('card-dance-video')).toBeInTheDocument()
  })
  it('does not auto-play when celebrations are turned off, but Dance! still works', () => {
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false }))
    render(<CardDance word="peas" trigger={1} />)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    fireEvent.click(screen.getByTestId('card-dance-replay'))
    expect(screen.getByTestId('card-dance-video')).toBeInTheDocument()
  })
})

describe('Trace & sign / Homework word card celebration dance', () => {
  async function mount(word: string) {
    render(<MemoryRouter><Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={() => {}} languages={() => ['en']} announceLetters={false} /></Layout></MemoryRouter>)
    await tick(0)
  }
  it('APPLE: finishing the word starts the apple dance inside the card, and the card is marked so it does not rock', async () => {
    await mount('APPLE')
    const art = screen.getByTestId('word-card-art')
    expect(art).toHaveClass('has-card-dance')
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    for (const l of 'APPL') await traceLetter(l)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    await traceLetter('E')
    const v = screen.getByTestId('card-dance-video')
    expect(v.getAttribute('src')).toBe('/card-animations/apple-dance.mp4?v=d2')
    expect(art).toContainElement(v)
    await tick(4300)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
  })
  it('COW (no dance yet): keeps the existing celebration and has no Dance! button', async () => {
    await mount('COW')
    for (const l of 'COW') await traceLetter(l)
    expect(screen.queryByTestId('card-dance-video')).toBeNull()
    expect(screen.queryByTestId('card-dance-replay')).toBeNull()
    expect(screen.getByTestId('word-card-art')).not.toHaveClass('has-card-dance')
  })
})
