import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from './Layout'
import { InkRegion } from './InkRegion'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { getLanguages, resetLanguageStore } from '../lib/i18n/langPrefs'
import type { ChildProfile } from '../lib/profile/types'

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 }) // keyboard-style activation passes the deliberate-tap guard

function App({ child = null }: { child?: ChildProfile | null }) {
  return (
    <MemoryRouter>
      <CurrentChildContext.Provider value={{ child, setChild: () => {} }}>
        <Layout nav={[{ to: '/', label: 'Home' }]}><InkRegion label="Tracing area"><canvas data-testid="cv" /></InkRegion></Layout>
      </CurrentChildContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); resetLanguageStore() })
afterEach(() => { cleanup(); delete (window as unknown as Record<string, unknown>).speechSynthesis })

describe('language picker in the top bar', () => {
  it('one tap turns Spanish on as the second language, and the choice is saved', () => {
    render(<App />)
    const es = screen.getByRole('button', { name: /^Spanish, off/ })
    tap(es)
    expect(screen.getByRole('button', { name: /^Spanish, on, spoken second/ })).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(localStorage.getItem('bloom:languages')!)).toEqual(['en', 'es'])
    cleanup(); resetLanguageStore()
    render(<App />) // reopen: still English + Spanish
    expect(screen.getByRole('button', { name: /^English, on, spoken first/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Spanish, on, spoken second/ })).toBeInTheDocument()
  })

  it('swap changes which language is spoken first; tapping one of two turns it off', () => {
    render(<App />)
    tap(screen.getByRole('button', { name: /^Mandarin Chinese, off/ }))
    tap(screen.getByRole('button', { name: /^Swap order/ }))
    expect(getLanguages()).toEqual(['zh', 'en'])
    tap(screen.getByRole('button', { name: /^English, on/ }))
    tap(screen.getByRole('button', { name: /^English \(second\)/ }))
    expect(getLanguages()).toEqual(['zh'])
  })

  it('lives in the fixed top bar; its options open in a floating panel, not inside the tracing area', () => {
    render(<App />)
    const header = document.querySelector('header.topbar')!
    const group = screen.getByRole('group', { name: 'Spoken languages' })
    expect(header).toContainElement(group)
    tap(screen.getByRole('button', { name: 'More language options' }))
    const panel = screen.getByRole('region', { name: 'Language options' })
    expect(panel).toHaveClass('lang-more-panel')
    expect(document.body).toContainElement(panel)
    expect(document.querySelector('.ink-region')).not.toContainElement(panel)
    expect(document.querySelector('main')).not.toContainElement(panel)
    expect(document.querySelector('main')).not.toContainElement(group)
  })

  it('tapping English or ⋯ opens the menu, and choosing Español adds it as the second language', () => {
    render(<App />)
    expect(getLanguages()).toEqual(['en'])
    tap(screen.getByRole('button', { name: /^English, on/ }))
    const panel = screen.getByRole('region', { name: 'Language options' })
    expect(panel).toBeInTheDocument()
    tap(screen.getByRole('button', { name: /^Español$/ }))
    expect(getLanguages()).toEqual(['en', 'es'])
    expect(JSON.parse(localStorage.getItem('bloom:languages')!)).toEqual(['en', 'es'])
    expect(screen.queryByRole('region', { name: 'Language options' })).toBeNull()
  })

  it("a child's home languages are the suggested pair and the default until someone picks", () => {
    const child: ChildProfile = { id: 'c1', parentId: 'p', name: 'Eva', sex: 'girl', createdAt: 0, homeLanguages: ['es', 'en'] }
    render(<App child={child} />)
    expect(getLanguages()).toEqual(['en', 'es'])
    tap(screen.getByRole('button', { name: /^Mandarin Chinese, off/ }))
    expect(getLanguages()).toEqual(['en', 'zh'])
    tap(screen.getByRole('button', { name: 'More language options' }))
    tap(screen.getByRole('button', { name: /Home languages \(Eva\): English \+ Español/ }))
    expect(getLanguages()).toEqual(['en', 'es'])
  })

  it('shows a visible "no voice" hint for a language the device cannot speak', () => {
    Object.assign(window, { speechSynthesis: { getVoices: () => [{ lang: 'en-US', name: 'Samantha' }, { lang: 'es-MX', name: 'Paulina' }], addEventListener() {}, removeEventListener() {}, cancel() {}, speak() {} }, SpeechSynthesisUtterance: class {} })
    render(<App />)
    const zh = screen.getByRole('button', { name: /^Mandarin Chinese, off\. No voice for this language on this device/ })
    expect(zh).toHaveTextContent('no voice')
    expect(screen.getByRole('button', { name: /^Spanish, off$/ })).not.toHaveTextContent('no voice')
  })
})
