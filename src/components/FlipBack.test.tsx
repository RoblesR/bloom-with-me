import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FlipCard } from './FlipCard'
import { MemoryStore, setStore } from '../lib/storage/store'
import { saveCardAnimation } from '../lib/board/cardMedia'

beforeEach(() => {
  setStore(new MemoryStore())
  URL.createObjectURL = vi.fn(() => 'blob:clip')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => cleanup())

describe('flip back: celebration video + neon word + definition', () => {
  it('Apple with a saved clip: back shows the video (muted, inline, loop) with the neon word in its own row above it and the definition below', async () => {
    await saveCardAnimation('word-apple', new Blob([new Uint8Array(10)], { type: 'video/mp4' }))
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(await screen.findByRole('button', { name: 'Flip the apple card' }))
    const back = screen.getByTestId('flip-back')
    const video = await screen.findByTestId('flip-back-video') as HTMLVideoElement
    expect(video.muted).toBe(true)
    expect(video).toHaveAttribute('playsinline')
    expect(video).toHaveAttribute('loop')
    const word = screen.getByTestId('flip-back-word')
    expect(Array.from(word.querySelectorAll('.neon-letter')).map((e) => e.textContent).join('')).toBe('APPLE')
    // Top to bottom: neon name (its own row), clip, definition — the name is never laid over the clip or definition.
    expect(word.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(back.firstElementChild).toBe(word)
    expect(word.compareDocumentPosition(back.querySelector('.flip-definition')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(back.querySelector('.flip-definition')).toHaveTextContent('A round fruit that is red or green')
  })
  it('no saved clip: back shows the neon word and the definition only', async () => {
    render(<FlipCard text="DOG"><p>front</p></FlipCard>)
    fireEvent.click(await screen.findByRole('button', { name: 'Flip the dog card' }))
    await screen.findByTestId('flip-back-word')
    expect(screen.queryByTestId('flip-back-video')).toBeNull()
    expect(screen.getByTestId('flip-back').querySelector('.flip-definition')).toHaveTextContent('barks')
  })
  it('a card with a clip but no definition can still flip', async () => {
    await saveCardAnimation('word-xylophone', new Blob([new Uint8Array(10)], { type: 'video/mp4' }))
    render(<FlipCard text="Xylophone"><p>front</p></FlipCard>)
    await waitFor(() => expect(screen.getByTestId('flip-card')).toBeInTheDocument())
  })
})

describe('flip back layout CSS: neon name in its own row, definition readable', () => {
  it('the back neon word is in normal flow (not absolutely positioned over the definition)', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8')
    const rules = [...css.matchAll(/([^{}]*\.flip-back-word[^{}]*)\{([^}]*)\}/g)]
    expect(rules.length).toBeGreaterThan(0)
    for (const [, , body] of rules) expect(body).not.toMatch(/position:\s*absolute/)
    expect(rules.some(([, , body]) => /position:\s*static/.test(body))).toBe(true)
  })
  it('centers the written definition on the flipped back', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/\.flip-back \.flip-definition \{[^}]*text-align:\s*center/)
    expect(css).toMatch(/\.flip-definition > span \{[^}]*text-align:\s*center/)
  })
})
