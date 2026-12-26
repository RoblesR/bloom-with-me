import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { I_WANT_STARTERS, type StarterId } from './starters'

type NavState = Record<string, unknown>
const stateOf = (s: unknown): NavState => s && typeof s === 'object' && !Array.isArray(s) ? s as NavState : {}

/** Each open Talk board section sits directly above the starter picker in browser history. */
export function useBoardNavigation(onPicker: () => void) {
  const location = useLocation()
  const navigate = useNavigate()
  const state = stateOf(location.state)
  const requested = new URLSearchParams(location.search).get('section')
  const selected = I_WANT_STARTERS.find((s) => s.id === requested)?.id ?? null
  const isPicker = !selected && state.talkBoardPicker === true
  // The board still opens on "I want" so it is usable right away.
  const activeStarter: StarterId | null = selected ?? (isPicker ? null : 'want')
  const fromPicker = !!selected && state.talkBoardFromPicker === true
  const initialized = useRef<string | null>(null)

  const target = (id: StarterId | null) => {
    const params = new URLSearchParams(location.search)
    if (id) params.set('section', id)
    else params.delete('section')
    return { pathname: location.pathname, search: params.toString() ? '?' + params.toString() : '', hash: location.hash }
  }
  const pickerState = { ...state, talkBoardPicker: true, talkBoardFromPicker: false }
  const sectionState = { ...state, talkBoardPicker: false, talkBoardFromPicker: true }

  useEffect(() => {
    if (isPicker || fromPicker) { initialized.current = null; return }
    const key = location.key + ':' + location.pathname + location.search
    if (initialized.current === key) return
    initialized.current = key
    const initial = selected ?? 'want'
    const params = new URLSearchParams(location.search)
    params.delete('section')
    const pickerSearch = params.toString() ? '?' + params.toString() : ''
    params.set('section', initial)
    const base = stateOf(location.state)
    navigate({ pathname: location.pathname, search: pickerSearch, hash: location.hash }, {
      replace: true, state: { ...base, talkBoardPicker: true, talkBoardFromPicker: false }, preventScrollReset: true,
    })
    navigate({ pathname: location.pathname, search: '?' + params.toString(), hash: location.hash }, {
      state: { ...base, talkBoardPicker: false, talkBoardFromPicker: true }, preventScrollReset: true,
    })
  }, [location, isPicker, fromPicker, selected, navigate])

  const openSection = (id: StarterId) => {
    if (fromPicker) {
      if (id !== activeStarter) navigate(target(id), { replace: true, state: sectionState, preventScrollReset: true })
    } else {
      navigate(target(id), { state: sectionState, preventScrollReset: true })
    }
  }

  const backToPicker = () => {
    if (fromPicker) navigate(-1)
    else if (!isPicker) navigate(target(null), { replace: true, state: pickerState, preventScrollReset: true })
  }

  const callback = useRef(onPicker)
  const previous = useRef(activeStarter)
  useEffect(() => { callback.current = onPicker })
  useEffect(() => {
    const before = previous.current
    previous.current = activeStarter
    if (before && !activeStarter) {
      callback.current()
      const main = document.getElementById('main')
      const picker = document.querySelector('[data-testid="i-want-section"]')
      if (main && picker) {
        // Bring the starter choices into view even when the previous spoken card is still shown above them.
        const offset = picker.getBoundingClientRect().top - main.getBoundingClientRect().top
        main.scrollTop = Math.max(0, main.scrollTop + offset - 12)
      } else if (main) main.scrollTop = 0
    }
  }, [activeStarter])

  return { activeStarter, openSection, backToPicker }
}
