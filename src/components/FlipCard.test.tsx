import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FlipCard } from './FlipCard'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setCustomDefinition } from '../lib/cards/definitions'

const swipe = (el: HTMLElement, dx: number, dy = 0) => {
  fireEvent.pointerDown(el, { clientX: 200, clientY: 200 })
  fireEvent.pointerUp(el, { clientX: 200 + dx, clientY: 200 + dy })
}
beforeEach(() => setStore(new MemoryStore()))
afterEach(() => cleanup())

describe('flip flashcard', () => {
  it('Apple: the Flip button turns the card to its definition and back', async () => {
    render(<FlipCard text="APPLE"><p>front picture</p></FlipCard>)
    const card = await screen.findByTestId('flip-card')
    expect(card).toHaveAttribute('data-flipped', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Flip the apple card' }))
    expect(card).toHaveAttribute('data-flipped', 'true')
    expect(screen.getByTestId('flip-back')).toHaveTextContent('A round fruit that is red or green and grows on trees. You can eat it raw or cooked.')
    fireEvent.click(screen.getByRole('button', { name: 'Flip the apple card' }))
    expect(card).toHaveAttribute('data-flipped', 'false')
  })
  it('swiping left or right flips; swiping up and down or tapping does not', async () => {
    render(<FlipCard text="Dog"><p>front</p></FlipCard>)
    const card = await screen.findByTestId('flip-card')
    swipe(card, -80)
    expect(card).toHaveAttribute('data-flipped', 'true')
    swipe(card, 90)
    expect(card).toHaveAttribute('data-flipped', 'false')
    swipe(card, 5, 90)
    expect(card).toHaveAttribute('data-flipped', 'false')
    fireEvent.click(screen.getByText('front'))
    expect(card).toHaveAttribute('data-flipped', 'false')
  })
  it('unknown words have no flip unless a grown-up saved a definition', async () => {
    render(<FlipCard text="Xylophone"><p>front</p></FlipCard>)
    expect(screen.queryByTestId('flip-card')).toBeNull()
    cleanup()
    await setCustomDefinition('Xylophone', 'A musical instrument with wooden bars you hit with mallets.')
    render(<FlipCard text="Xylophone"><p>front</p></FlipCard>)
    await waitFor(() => expect(screen.getByTestId('flip-card')).toBeInTheDocument())
    expect(screen.getByTestId('flip-back')).toHaveTextContent('wooden bars')
  })
})
