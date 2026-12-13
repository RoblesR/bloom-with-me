import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Board } from './Board'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore } from '../lib/storage/store'
import { LocalSharedCards, setSharedCards, setSharedCardsBackend } from '../lib/shared/sharedCards'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

const DEF = 'An apple is a crunchy fruit we eat raw or bake into pies and treats.'

beforeEach(async () => {
  localStorage.clear(); setStore(new MemoryStore())
  const be = new LocalSharedCards(() => true)
  const saved = await be.save({ word: 'APPLE', definition: DEF, category: 'fruits', published: true }, { photo: new Blob(['x'], { type: 'image/png' }) })
  setSharedCardsBackend(be)
  setSharedCards([saved])
})
afterEach(() => { cleanup(); setSharedCardsBackend(null); setSharedCards([]) })

describe('shared produce card: the front shows the photo and the word, the definition is only on the back', () => {
  it('front has no definition text; after Flip the back shows the definition', async () => {
    const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }
    render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
    const flip = await screen.findByRole('button', { name: 'Flip the apple card' })
    const card = flip.closest('.flip-card') as HTMLElement
    const front = card.querySelector('.flip-front') as HTMLElement
    const back = within(card).getByTestId('flip-back')
    expect(front.textContent).toContain('Apple')
    expect(front.textContent).not.toContain('crunchy')
    expect(front.querySelector('.flip-definition')).toBeNull()
    expect(card.textContent?.split(DEF).length).toBe(2) // the definition appears exactly once on the card: on the back
    expect(back.querySelector('.flip-definition')).toHaveTextContent(DEF)
    fireEvent.click(flip)
    await waitFor(() => expect(card).toHaveAttribute('data-flipped', 'true'))
    expect(back.querySelector('.flip-definition')).toHaveTextContent(DEF)
  })

  it('CSS: on a card front a photo is shown whole (contain) over a blurred copy that fills the card; the back is not touched', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body] as const)
    const fg = rules.filter(([sel]) => /card-photo-fg/.test(sel))
    const bg = rules.filter(([sel]) => /card-photo-bg/.test(sel) && /flip-front-bleed/.test(sel))
    expect(fg.length).toBeGreaterThan(0)
    for (const [, body] of fg) expect(body).toMatch(/object-fit:\s*contain/)
    expect(bg.length).toBeGreaterThan(0)
    for (const [, body] of bg) { expect(body).toMatch(/object-fit:\s*cover/); expect(body).toMatch(/blur/) }
    for (const [sel] of [...fg, ...bg]) expect(sel).not.toMatch(/flip-back/)
  })
})
