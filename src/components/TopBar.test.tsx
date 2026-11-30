import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from './Layout'
import { TopBarTools } from './TopBar'
import { InkRegion } from './InkRegion'
import { useInkPointer } from '../lib/ui/useInkPointer'
import { inkBusy, resetInkForTests } from '../lib/ui/inkGuard'

function pe(type: string, init: { pointerId?: number; isPrimary?: boolean; button?: number; clientX?: number; clientY?: number; detail?: number } = {}) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: init.clientX ?? 10, clientY: init.clientY ?? 10, button: init.button ?? 0, detail: init.detail ?? 1 })
  Object.defineProperty(e, 'pointerId', { value: init.pointerId ?? 1 })
  Object.defineProperty(e, 'isPrimary', { value: init.isPrimary ?? true })
  return e
}

let under: Element | null = null
beforeEach(() => {
  resetInkForTests()
  under = null
  ;(document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint = () => under
})
afterEach(() => { cleanup(); vi.useRealTimers() })

function Canvas({ onDraw }: { onDraw: () => void }) {
  const p = useInkPointer({ onStart: onDraw, onMove: onDraw, onEnd: () => {} })
  return <InkRegion label="Writing"><canvas data-testid="cv" {...p} /></InkRegion>
}

function Page({ onTool, onDraw }: { onTool: () => void; onDraw: () => void }) {
  return (
    <MemoryRouter>
      <Layout nav={[{ to: '/', label: 'Home' }]}>
        <TopBarTools><button type="button" onClick={onTool}>Clear</button></TopBarTools>
        <Canvas onDraw={onDraw} />
      </Layout>
    </MemoryRouter>
  )
}

function tap(el: Element, opts: { upOn?: Element | null; down?: boolean } = {}) {
  if (opts.down !== false) el.dispatchEvent(pe('pointerdown'))
  under = opts.upOn === undefined ? el : opts.upOn
  el.dispatchEvent(pe('pointerup'))
  el.dispatchEvent(pe('click'))
}

describe('top bar', () => {
  it('puts page tools and the keyboard button in the fixed bar, not in the writing area', () => {
    render(<Page onTool={() => {}} onDraw={() => {}} />)
    const bar = document.querySelector('header.topbar')!
    expect(bar.contains(screen.getByText('Clear'))).toBe(true)
    expect(bar.contains(screen.getByRole('button', { name: /type a phrase/i }))).toBe(true)
    expect(document.querySelector('.ink-region')!.querySelectorAll('button, a, input, select').length).toBe(0)
  })

  it('a deliberate tap (down and up on the same button) works', () => {
    const onTool = vi.fn()
    render(<Page onTool={onTool} onDraw={() => {}} />)
    tap(screen.getByText('Clear'))
    expect(onTool).toHaveBeenCalledTimes(1)
  })

  it('sliding off the button before lifting does nothing', () => {
    const onTool = vi.fn()
    render(<Page onTool={onTool} onDraw={() => {}} />)
    tap(screen.getByText('Clear'), { upOn: document.body })
    expect(onTool).not.toHaveBeenCalled()
  })

  it('a click without a pointerdown on that button is ignored', () => {
    const onTool = vi.fn()
    render(<Page onTool={onTool} onDraw={() => {}} />)
    tap(screen.getByText('Clear'), { down: false })
    expect(onTool).not.toHaveBeenCalled()
  })

  it('keyboard activation still works', () => {
    const onTool = vi.fn()
    render(<Page onTool={onTool} onDraw={() => {}} />)
    screen.getByText('Clear').dispatchEvent(pe('click', { detail: 0 }))
    expect(onTool).toHaveBeenCalledTimes(1)
  })
})

describe('writing canvas isolation', () => {
  it('a stroke cannot activate a top-bar button, even dragged onto it, or right after lifting', () => {
    vi.useFakeTimers()
    const onTool = vi.fn(), onDraw = vi.fn()
    render(<Page onTool={onTool} onDraw={onDraw} />)
    const cv = screen.getByTestId('cv'), btn = screen.getByText('Clear')
    act(() => { cv.dispatchEvent(pe('pointerdown')) })
    expect(onDraw).toHaveBeenCalled()
    expect(inkBusy()).toBe(true)
    expect(document.body.classList.contains('inking')).toBe(true)
    // while drawing, a tap on the bar (e.g. other hand / palm) is ignored
    tap(btn)
    expect(onTool).not.toHaveBeenCalled()
    // the finger lifts over the button: the click the browser synthesizes is ignored too
    act(() => { cv.dispatchEvent(pe('pointerup')) })
    under = btn
    btn.dispatchEvent(pe('click'))
    expect(onTool).not.toHaveBeenCalled()
    // after the grace period, a deliberate tap works again
    act(() => { vi.advanceTimersByTime(1000) })
    tap(btn)
    expect(onTool).toHaveBeenCalledTimes(1)
  })

  it('pointerdown on the canvas prevents default (no focus, selection or long-press menu)', () => {
    render(<Page onTool={() => {}} onDraw={() => {}} />)
    const cv = screen.getByTestId('cv')
    const down = pe('pointerdown')
    act(() => { cv.dispatchEvent(down) })
    expect(down.defaultPrevented).toBe(true)
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    cv.dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
    act(() => { cv.dispatchEvent(pe('pointerup')) })
  })

  it('ignores a second pointer while drawing (palm / multi-touch)', () => {
    const onDraw = vi.fn()
    render(<Page onTool={() => {}} onDraw={onDraw} />)
    const cv = screen.getByTestId('cv')
    act(() => { cv.dispatchEvent(pe('pointerdown', { pointerId: 1 })) })
    onDraw.mockClear()
    act(() => {
      cv.dispatchEvent(pe('pointerdown', { pointerId: 2 }))
      cv.dispatchEvent(pe('pointermove', { pointerId: 2 }))
    })
    expect(onDraw).not.toHaveBeenCalled()
    act(() => { cv.dispatchEvent(pe('pointermove', { pointerId: 1 })) })
    expect(onDraw).toHaveBeenCalledTimes(1)
    act(() => { cv.dispatchEvent(pe('pointerup', { pointerId: 1 })) })
  })

  it('moves that never started on the canvas do not draw', () => {
    const onDraw = vi.fn()
    render(<Page onTool={() => {}} onDraw={onDraw} />)
    act(() => { screen.getByTestId('cv').dispatchEvent(pe('pointermove', { pointerId: 7 })) })
    expect(onDraw).not.toHaveBeenCalled()
  })
})
