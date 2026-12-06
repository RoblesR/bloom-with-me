import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from '../../components/Layout'
import { Home } from '../../pages/Home'
import { UI_LANGS, UI_LANG_KEY, getUiLang, resetUiLang, setUiLang, translate } from './ui'
import { ROWS } from './uiStrings'
import { getLanguages, resetLanguageStore } from './langPrefs'

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })

beforeEach(() => { localStorage.clear(); resetLanguageStore(); resetUiLang() })
afterEach(() => { cleanup(); localStorage.clear(); resetUiLang() })

describe('UI language table', () => {
  it('offers English plus Spanish, Chinese, Vietnamese, Tagalog, Korean, Arabic, Russian, Portuguese, French', () => {
    expect(UI_LANGS.map((l) => l.code)).toEqual(['en', 'es', 'zh', 'vi', 'tl', 'ko', 'ar', 'ru', 'pt', 'fr'])
  })
  it('every row has a non-empty entry for every language and no duplicate keys', () => {
    for (const r of ROWS) { expect(r).toHaveLength(UI_LANGS.length); r.forEach((c) => expect(c.trim()).not.toBe('')) }
    expect(new Set(ROWS.map((r) => r[0])).size).toBe(ROWS.length)
  })
  it('translates, and falls back to English for anything unknown', () => {
    expect(translate('es', 'Settings')).toBe('Ajustes')
    expect(translate('fr', 'Not in the table')).toBe('Not in the table')
  })
  it('persists the choice and restores it', () => {
    setUiLang('vi')
    expect(localStorage.getItem(UI_LANG_KEY)).toBe('vi')
    resetUiLang()
    expect(getUiLang()).toBe('vi')
  })
  it('ignores junk in storage', () => {
    localStorage.setItem(UI_LANG_KEY, 'xx'); resetUiLang()
    expect(getUiLang()).toBe('en')
  })
})

function App() {
  return (
    <MemoryRouter>
      <Layout nav={[{ to: '/', label: 'Home' }, { to: '/settings', label: 'Settings' }]}><Home /></Layout>
    </MemoryRouter>
  )
}

describe('tapping an app language in the top bar', () => {
  it('starts in English, switches the labels immediately, and persists', () => {
    render(<App />)
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getAllByText('Settings').length).toBeGreaterThan(0)
    tap(screen.getByRole('button', { name: /app language: english/i }))
    const panel = screen.getByRole('region', { name: 'App language' })
    tap(within(panel).getByRole('radio', { name: 'Español' }))
    expect(screen.getAllByText('Ajustes').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Entrada para niños').length).toBeGreaterThan(0) // Home buttons too
    expect(document.documentElement.lang).toBe('es')
    expect(document.documentElement.dir).toBe('ltr')
    expect(localStorage.getItem(UI_LANG_KEY)).toBe('es')
  })

  it('Arabic is right-to-left, and switching back restores left-to-right', () => {
    render(<App />)
    tap(screen.getByRole('button', { name: /app language/i }))
    tap(screen.getByRole('radio', { name: 'العربية' }))
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    expect(screen.getAllByText('الإعدادات').length).toBeGreaterThan(0)
    tap(screen.getByRole('button', { name: /app language|لغة التطبيق/i }))
    tap(screen.getByRole('radio', { name: 'English' }))
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('the menu is a fixed portal on document.body, shows the ASL notice and the draft note', () => {
    render(<App />)
    tap(screen.getByRole('button', { name: /app language/i }))
    const panel = screen.getByRole('region', { name: 'App language' })
    expect(panel.parentElement).toBe(document.body)
    expect(panel.style.position).toBe('fixed')
    expect(within(panel).getByTestId('asl-notice')).toHaveTextContent(/American Sign Language \(ASL\)/)
    expect(panel).toHaveTextContent(/native speaker should review/i)
    for (const l of UI_LANGS) expect(within(panel).getByRole('radio', { name: l.nativeName })).toBeInTheDocument()
  })

  it('the notice itself is translated, but still says ASL', () => {
    setUiLang('es')
    render(<App />)
    tap(screen.getByRole('button', { name: /idioma de la app/i }))
    expect(screen.getByTestId('asl-notice')).toHaveTextContent(/Lengua de Señas Americana \(ASL\)/)
  })

  it('does not touch the spoken second-language setting', () => {
    render(<App />)
    const before = getLanguages()
    tap(screen.getByRole('button', { name: /app language/i }))
    tap(screen.getByRole('radio', { name: '简体中文' }))
    expect(getLanguages()).toEqual(before)
    expect(localStorage.getItem('bloom:languages')).toBeNull()
  })
})
