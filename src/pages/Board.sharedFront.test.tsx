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
    fireEvent.click(await screen.findByTestId('i-want-eat')); const flip = await screen.findByRole('button', { name: 'Flip the apple card' })
    const card = flip.closest('.flip-card') as HTMLElement
    const front = card.querySelector('.flip-front') as HTMLElement
    const back = within(card).getByTestId('flip-back')
    expect(front.textContent).toContain('Apple')
    expect(front.textContent).not.toContain('crunchy')
    expect(front.querySelector('.flip-definition')).toBeNull()
    expect(card.textContent?.split(DEF).length).toBe(2) // the definition appears exactly once on the card: on the back
    expect(back.querySelector('.flip-definition')).toHaveTextContent(DEF)
    fireEvent.click(flip)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Flip the apple card' }).closest('.flip-card')).toHaveAttribute('data-flipped', 'true'))
    expect(within(screen.getByRole('button', { name: 'Flip the apple card' }).closest('.flip-card') as HTMLElement).getByTestId('flip-back').querySelector('.flip-definition')).toHaveTextContent(DEF)
  })

  it('CSS: on a card front a photo is shown whole (contain) with NO blurred backdrop outline; the back is not touched', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body] as const)
    const fg = rules.filter(([sel]) => /card-photo-fg/.test(sel))
    const bg = rules.filter(([sel]) => /card-photo-bg/.test(sel) && /flip-front-bleed/.test(sel))
    expect(fg.length).toBeGreaterThan(0)
    for (const [, body] of fg) expect(body).toMatch(/object-fit:\s*contain/)
    expect(bg.length).toBeGreaterThan(0)
    for (const [, body] of bg) { expect(body).toMatch(/display:\s*none/); expect(body).not.toMatch(/blur/) }
    for (const [sel] of [...fg, ...bg]) expect(sel).not.toMatch(/flip-back/)
  })
  it('CSS: a front whose photo is a printed card picture hides the app word text visually but keeps it for screen readers; other fronts and the back are untouched', async () => {
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body] as const)
    const hide = rules.filter(([sel]) => /printed-card-photo/.test(sel))
    expect(hide.length).toBe(1)
    const [sel, body] = hide[0]
    expect(sel).toMatch(/\.flip-front-bleed:has\(\.printed-card-photo\) > \.phrase-btn > \.phrase-label/)
    expect(sel).toMatch(/\.flip-front-bleed:has\(\.printed-card-photo\) > \.word-card > \.word-progress/)
    expect(sel).not.toMatch(/flip-back/)
    expect(body).toMatch(/clip:\s*rect\(0 0 0 0\)/) // visually hidden, still readable by screen readers
    expect(body).not.toMatch(/display:\s*none/)
  })

  it('a shared photo that is NOT a printed card picture keeps the app word text on the front', async () => {
    const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }
    render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('i-want-eat')); const flip = await screen.findByRole('button', { name: 'Flip the apple card' })
    const card = flip.closest('.flip-card') as HTMLElement
    await waitFor(() => expect(card.querySelector('.flip-front')).not.toBeNull())
    expect(card.querySelector('.printed-card-photo')).toBeNull()
    expect(card.querySelector('.phrase-label')).toHaveTextContent('Apple')
  })
})
