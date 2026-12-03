import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryStore, setStore } from '../lib/storage/store'
import { SessionContext } from '../lib/auth/Session'
import type { ParentAccount } from '../lib/auth/auth'
import { TopBarSlot } from '../components/TopBar'
import { Homework, drawingFileName } from './Homework'

const ctxStub = new Proxy({}, { get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 0 }) : () => {}), set: () => true })
HTMLCanvasElement.prototype.getContext = (() => ctxStub) as unknown as HTMLCanvasElement['getContext']

const adult: ParentAccount = { id: 'p1', email: 'grownup@example.com', createdAt: 1 }

function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return (
    <TopBarSlot.Provider value={slot}>
      <div id="page-tools" role="toolbar" aria-label="Page tools" ref={setSlot} />
      <main id="main">{children}</main>
    </TopBarSlot.Provider>
  )
}

function ui(parent: ParentAccount | null = null) {
  return render(
    <SessionContext.Provider value={{ parent, setParent: () => {}, isAdmin: false, signOut: async () => {} }}>
      <Harness><Homework /></Harness>
    </SessionContext.Provider>,
  )
}

function openDraw(parent: ParentAccount | null = null) {
  ui(parent)
  fireEvent.click(screen.getByRole('button', { name: 'Free drawing' }))
}

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => { cleanup(); document.body.classList.remove('no-scroll') })

describe('drawingFileName', () => {
  it('uses the local date as bloom-drawing-YYYY-MM-DD.png', () => {
    expect(drawingFileName(new Date(2026, 11, 2))).toBe('bloom-drawing-2026-12-02.png')
  })
})

describe('Free drawing', () => {
  it('opens a full-page canvas and locks page scroll until you leave', () => {
    openDraw()
    expect(screen.getByRole('heading', { name: 'Free drawing', hidden: true })).toBeInTheDocument()
    expect(document.querySelector('.homework-draw')).toBeTruthy()
    expect(document.querySelector('.homework-canvas')).toBeTruthy()
    expect(document.body).toHaveClass('no-scroll')
    const ink = document.querySelector('.ink-region') as HTMLElement
    expect(ink.querySelectorAll('button, a, input, select').length).toBe(0)
    const tools = document.getElementById('page-tools') as HTMLElement
    expect(tools).toContainElement(screen.getByRole('button', { name: 'Weekly plan' }))
    expect(tools).toContainElement(screen.getByRole('button', { name: 'Crayons' }))
    expect(tools).toContainElement(screen.getByLabelText('Crayon size'))
    expect(tools).toContainElement(screen.getByText('Worksheet photo'))
    expect(tools).toContainElement(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(screen.getByRole('button', { name: 'Weekly plan' }))
    expect(document.body).not.toHaveClass('no-scroll')
    expect(document.querySelector('.homework-draw')).toBeNull()
  })

  it('opens a box of 12 crayon radios and updates the selected color', () => {
    openDraw()
    fireEvent.click(screen.getByRole('button', { name: 'Crayons' }))
    const box = document.getElementById('crayon-box') as HTMLElement
    expect(box).toHaveAttribute('role', 'radiogroup')
    const radios = within(box).getAllByRole('radio')
    expect(radios).toHaveLength(12)
    expect(within(box).getByRole('radio', { name: 'Red' })).toHaveAttribute('aria-checked', 'true')
    expect(within(box).getByRole('radio', { name: 'Peach' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(within(box).getByRole('radio', { name: 'Blue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Crayons' }))
    const again = document.getElementById('crayon-box') as HTMLElement
    expect(within(again).getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true')
    expect(within(again).getByRole('radio', { name: 'Red' })).toHaveAttribute('aria-checked', 'false')
  })

  it('hides Print or share when no grown-up is signed in', () => {
    openDraw(null)
    expect(document.querySelector('.homework-draw')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Print or share' })).toBeNull()
  })

  it('shows Print or share for a signed-in grown-up, in the top bar, with a small menu', () => {
    openDraw(adult)
    const printBtn = screen.getByRole('button', { name: 'Print or share' })
    expect(document.getElementById('page-tools')).toContainElement(printBtn)
    expect(document.querySelector('.ink-region')!.contains(printBtn)).toBe(false)
    fireEvent.click(printBtn)
    const menu = screen.getByRole('menu', { name: 'Print or share' })
    expect(within(menu).getByRole('menuitem', { name: 'Print' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Share or save' })).toBeInTheDocument()
  })
})
