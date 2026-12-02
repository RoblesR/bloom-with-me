import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { SessionContext } from '../lib/auth/Session'
import { LANG_CODES, LANGUAGES } from '../lib/i18n/languages'
import { DEFAULT_PRAISE, applyPraise, loadPraiseLines, praiseTemplate, resetPraiseCache } from '../lib/i18n/praiseLines'
import { Settings } from './Settings'

afterEach(() => { cleanup(); resetPraiseCache() })
beforeEach(() => { setStore(new MemoryStore()); resetPraiseCache(); localStorage.clear() })

const adult = { id: 'p1', email: 'grownup@example.com', createdAt: 1 }
function ui(opts: { isAdmin?: boolean; parent?: typeof adult | null } = {}) {
  const parent = opts.parent === undefined ? adult : opts.parent
  const isAdmin = opts.isAdmin ?? !!parent
  return render(
    <SessionContext.Provider value={{ parent, setParent: () => {}, isAdmin, signOut: async () => {} }}>
      <MemoryRouter><Settings /></MemoryRouter>
    </SessionContext.Provider>,
  )
}

describe('praise lines in Settings', () => {
  it('lets an admin edit every supported spoken language, preview with apple, reset one language, and persist the custom text', async () => {
    ui({ isAdmin: true })
    for (const lang of LANG_CODES) {
      const input = screen.getByLabelText(new RegExp(`${LANGUAGES[lang].name}.*${LANGUAGES[lang].nativeName}`))
      expect(input).toHaveValue(DEFAULT_PRAISE[lang])
    }
    expect(screen.getByText(`Preview: ${applyPraise(DEFAULT_PRAISE.en, 'apple')}`)).toBeInTheDocument()

    const en = screen.getByLabelText(/English/)
    fireEvent.change(en, { target: { value: 'Nice spelling, {word}!' } })
    expect(screen.getByText('Preview: Nice spelling, apple!')).toBeInTheDocument()
    fireEvent.blur(en)
    await waitFor(async () => expect((await loadPraiseLines()).en).toBe('Nice spelling, {word}!'))
    expect(praiseTemplate('es')).toBe(DEFAULT_PRAISE.es)

    fireEvent.click(screen.getAllByRole('button', { name: 'Reset to default' })[0])
    await waitFor(() => expect(screen.getByLabelText(/English/)).toHaveValue(DEFAULT_PRAISE.en))
    expect((await loadPraiseLines()).en).toBe(DEFAULT_PRAISE.en)
  })

  it('blocks saving a line that is missing {word} and shows a hint, without writing it', async () => {
    ui({ isAdmin: true })
    const en = screen.getByLabelText(/English/)
    fireEvent.change(en, { target: { value: 'Great job kiddo!' } })
    fireEvent.blur(en)
    expect(await screen.findByRole('alert')).toHaveTextContent(/\{word\}/)
    expect((await loadPraiseLines()).en).toBe(DEFAULT_PRAISE.en)
  })

  it('is hidden from anyone who is not an admin, including when no grown-up is signed in', () => {
    ui({ isAdmin: false, parent: adult })
    expect(screen.queryByRole('group', { name: /praise line after a word is spelled/i })).toBeNull()
    expect(screen.queryByLabelText(/English/)).toBeNull()
    cleanup()
    ui({ isAdmin: false, parent: null })
    expect(screen.queryByLabelText(/English/)).toBeNull()
  })
})
