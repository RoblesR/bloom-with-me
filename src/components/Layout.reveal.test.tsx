import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout, REVEAL_HOLD_MS, REVEAL_HOLD_PX, type NavItem } from './Layout'

const NAV: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/board', label: 'Talk board' },
  { to: '/profiles', label: 'Children' },
  { to: '/settings', label: 'Settings' },
]

const SHORT = '(max-height: 500px) and (orientation: landscape)'
const origMatchMedia = window.matchMedia

/** Mock matchMedia so only the queries in `matching` report as matching. */
function mockMedia(matching: (q: string) => boolean) {
  window.matchMedia = ((q: string) => ({
    matches: matching(q), media: q,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false, onchange: null,
  })) as typeof window.matchMedia
}
const shortLandscape = () => mockMedia((q) => q === SHORT)

function setup() {
  const { container } = render(
    <MemoryRouter>
      <Layout nav={NAV}><p>Page</p></Layout>
    </MemoryRouter>,
  )
  const main = container.querySelector('#main') as HTMLElement
  const header = container.querySelector('header.topbar') as HTMLElement
  let top = 0
  Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => top })
  const scrollTo = (y: number) => { top = y; fireEvent.scroll(main) }
  const hidden = () => header.classList.contains('is-away')
  return { main, header, scrollTo, hidden }
}

/** Hide the bar by scrolling down, as in short landscape. */
function hideBar(scrollTo: (y: number) => void, hidden: () => boolean) {
  scrollTo(40)
  scrollTo(100)
  expect(hidden()).toBe(true)
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers(); window.matchMedia = origMatchMedia })

describe('short-landscape menu reveal stays put', () => {
  it('reproduces the stuck case: momentum scroll right after tapping "☰ Menu" no longer hides the bar', () => {
    shortLandscape()
    const { scrollTo, hidden } = setup()
    hideBar(scrollTo, hidden)
    fireEvent.click(screen.getByRole('button', { name: 'Show menu' }))
    expect(hidden()).toBe(false)
    // Inertia keeps scrolling down right after the tap.
    for (const y of [110, 125, 140, 150]) { vi.advanceTimersByTime(50); scrollTo(y) }
    expect(hidden()).toBe(false)
    expect(screen.queryByRole('button', { name: 'Show menu' })).toBeNull()
  })

  it('keeps the bar visible after a reveal until both 1.5s passed and the page moved 60px further down', () => {
    shortLandscape()
    const { scrollTo, hidden } = setup()
    hideBar(scrollTo, hidden)
    fireEvent.click(screen.getByRole('button', { name: 'Show menu' }))
    // Far more than 60px of momentum, but within 1.5s: stays visible.
    vi.advanceTimersByTime(300)
    scrollTo(100 + REVEAL_HOLD_PX + 200)
    expect(hidden()).toBe(false)
    // After 1.5s, small movements (less than 60px from the reveal position) still don't hide it.
    vi.advanceTimersByTime(REVEAL_HOLD_MS + 10)
    scrollTo(100 + REVEAL_HOLD_PX - 5)
    scrollTo(100 + REVEAL_HOLD_PX - 1)
    expect(hidden()).toBe(false)
    // A deliberate new downward scroll of at least 60px from the reveal position hides it again.
    scrollTo(100 + REVEAL_HOLD_PX + 5)
    expect(hidden()).toBe(true)
  })

  it('after 1.5s with no further downward travel, the next deliberate downward scroll hides the bar normally', () => {
    shortLandscape()
    const { scrollTo, hidden } = setup()
    hideBar(scrollTo, hidden)
    fireEvent.click(screen.getByRole('button', { name: 'Show menu' }))
    vi.advanceTimersByTime(200)
    scrollTo(120) // momentum, under 60px
    expect(hidden()).toBe(false)
    vi.advanceTimersByTime(REVEAL_HOLD_MS)
    scrollTo(120 + REVEAL_HOLD_PX)
    expect(hidden()).toBe(true)
  })

  it('never auto-hides or closes the More panel while More is open', () => {
    shortLandscape()
    const { scrollTo, hidden } = setup()
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)
    expect(screen.getByRole('region', { name: 'More' })).toBeTruthy()
    vi.advanceTimersByTime(REVEAL_HOLD_MS * 3)
    for (const y of [50, 150, 300, 500]) scrollTo(y)
    expect(hidden()).toBe(false)
    expect(screen.getByRole('region', { name: 'More' })).toBeTruthy()
  })

  it('tapping More while the bar is hidden brings it back and keeps it there through momentum', () => {
    shortLandscape()
    const { scrollTo, hidden, header } = setup()
    hideBar(scrollTo, hidden)
    // The More button lives in the bar; simulate it being tapped once the bar is back.
    fireEvent.click(screen.getByRole('button', { name: 'Show menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    vi.advanceTimersByTime(100)
    scrollTo(400)
    expect(header).not.toHaveClass('is-away')
    expect(screen.getByRole('region', { name: 'More' })).toBeTruthy()
  })

  it('normal hide-on-scroll-down and show-on-scroll-up still work when there was no reveal', () => {
    shortLandscape()
    const { scrollTo, hidden } = setup()
    hideBar(scrollTo, hidden)
    scrollTo(60)
    expect(hidden()).toBe(false)
  })
})

describe('non-short layouts never hide the bar', () => {
  const cases: [string, (q: string) => boolean][] = [
    ['portrait phone', (q) => q.includes('max-width')],
    ['tablet / desktop', () => false],
    ['short portrait', (q) => q.includes('max-height: 500px') && !q.includes('landscape')],
  ]
  for (const [name, match] of cases) {
    it(`${name}: scrolling down never hides the bar`, () => {
      mockMedia(match)
      const { scrollTo, hidden } = setup()
      for (const y of [30, 100, 300, 600]) scrollTo(y)
      expect(hidden()).toBe(false)
      expect(screen.queryByRole('button', { name: 'Show menu' })).toBeNull()
    })
  }
})

describe('reveal button is easy to tap', () => {
  it('has at least a 44px target and sits above page content', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    const rule = css.match(/\.topbar-reveal \{([^}]*)\}/)![1]
    expect(Number(rule.match(/min-height: (\d+)px/)![1])).toBeGreaterThanOrEqual(44)
    expect(Number(rule.match(/min-width: (\d+)px/)![1])).toBeGreaterThanOrEqual(44)
    const z = Number(rule.match(/z-index: (\d+)/)![1])
    const bar = css.match(/\.topbar \{([^}]*)\}/)![1]
    expect(z).toBeGreaterThan(Number(bar.match(/z-index: (\d+)/)![1]))
    expect(z).toBeGreaterThan(5)
  })
})
