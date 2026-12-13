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
  it('every card flips: an unknown word shows its name and a gentle line, never a blank back; a saved definition replaces it', async () => {
    render(<FlipCard text="Xylophone"><p>front</p></FlipCard>)
    expect(screen.getByTestId('flip-card')).toBeInTheDocument()
    expect(screen.getByTestId('flip-back-word')).toHaveAttribute('aria-label', 'Xylophone')
    expect(screen.getByTestId('flip-back')).toHaveTextContent('“xylophone” is a new word. Let’s learn it together!')
    cleanup()
    render(<FlipCard text="Do you like music?"><p>front</p></FlipCard>)
    expect(screen.getByTestId('flip-back')).toHaveTextContent('Let’s say it together: “Do you like music.”')
    cleanup()
    await setCustomDefinition('Xylophone', 'A musical instrument with wooden bars you hit with mallets.')
    render(<FlipCard text="Xylophone"><p>front</p></FlipCard>)
    await waitFor(() => expect(screen.getByTestId('flip-card')).toBeInTheDocument())
    expect(screen.getByTestId('flip-back')).toHaveTextContent('wooden bars')
  })

describe('flip flashcard front: picture fills the whole card', () => {
  it('the front face has the full-bleed class and the small Flip button is still rendered on top', async () => {
    render(<FlipCard text="BANANA"><button type="button" className="phrase-btn"><img src="blob:banana" alt="" width={56} height={56} /><span className="phrase-label"><span>Banana</span></span></button></FlipCard>)
    const card = await screen.findByTestId('flip-card')
    const front = card.querySelector('.flip-front')!
    expect(front).toHaveClass('flip-front-bleed')
    expect(front.querySelector('img')).not.toBeNull()
    const flip = screen.getByRole('button', { name: 'Flip the banana card' })
    expect(flip).toBeInTheDocument()
    expect(flip).toHaveClass('flip-btn')
    // The back face is not given the front's full-bleed class.
    expect(screen.getByTestId('flip-back')).not.toHaveClass('flip-front-bleed')
  })
  it('CSS: the front picture fills the card edge to edge (absolute, inset 0, 100% x 100%) and the back is untouched', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body] as const)
    const pic = rules.filter(([sel]) => (/\.flip-front-bleed > \.phrase-btn > \.stack img/.test(sel) || /\.flip-front-bleed > \.word-card > \.word-card-art > img/.test(sel)) && !/card-photo-/.test(sel))
    expect(pic.some(([sel]) => /phrase-btn/.test(sel))).toBe(true)
    expect(pic.some(([sel]) => /word-card-art/.test(sel))).toBe(true)
    for (const [, body] of pic) {
      expect(body).toMatch(/width:\s*100%/)
      expect(body).toMatch(/height:\s*100%/)
      expect(body).toMatch(/object-fit:\s*cover/)
    }
    const fill = rules.filter(([sel]) => sel === '.flip-front-bleed > .phrase-btn > .stack' || sel === '.flip-front-bleed > .word-card > .word-card-art')
    expect(fill.length).toBe(2)
    for (const [, body] of fill) {
      expect(body).toMatch(/position:\s*absolute/)
      expect(body).toMatch(/inset:\s*0/)
    }
    // No full-bleed rule touches the back.
    for (const [sel] of rules) if (/flip-front-bleed/.test(sel)) expect(sel).not.toMatch(/flip-back/)
    const btn = rules.find(([sel]) => sel === '.flip-btn')
    expect(btn?.[1]).toMatch(/position:\s*absolute/)
  })
})
})
