import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getCardAnimation, isCardLocked, mediaVersion, onCardMediaChange, removeCardAnimation, saveCardAnimation } from '../lib/board/cardMedia'
import { isGrownUpMode, requestEdit } from '../lib/board/boardAccess'
import { useGrownUpAccount } from './CardPictureControls'
import { wordAnimationKeys } from './CelebrationAnimation'

/** Grown-up controls to attach, replace or remove the celebration animation of a homework word card. */
export function WordAnimationControls({ word }: { word: string }) {
  const grownUp = useGrownUpAccount()
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const [has, setHas] = useState(false)
  const [error, setError] = useState('')
  const [locked, setLocked] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const key = wordAnimationKeys(word)[0]
  useEffect(() => {
    let alive = true
    ;(async () => {
      let found = false
      let lock = false
      for (const k of wordAnimationKeys(word)) { found = found || !!(await getCardAnimation(k)); lock = lock || (await isCardLocked(k)) }
      if (alive) { setHas(found); setLocked(lock) }
    })()
    return () => { alive = false }
  }, [word, v])
  if (!grownUp) return null
  if (locked) return <p className="muted" data-testid="word-animation-locked">🔒 Picture locked. Unlock the picture on the talk board card to change its animation.</p>
  return (
    <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }} data-testid="word-animation-controls">
      <button type="button" className="btn small secondary" onClick={() => requestEdit(() => input.current?.click())}>{has ? 'Replace celebration animation' : 'Add celebration animation'}</button>
      {has && <button type="button" className="btn small secondary" onClick={() => requestEdit(() => { void Promise.all(wordAnimationKeys(word).map((k) => removeCardAnimation(k))) })}>Remove animation</button>}
      <input ref={input} type="file" accept="image/gif,image/webp,video/mp4,video/webm" hidden aria-label={`Celebration animation for ${word.toLowerCase()}`} onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ''
        if (!f || !isGrownUpMode()) return
        try { await saveCardAnimation(key, f); setError('') } catch (err) { setError(err instanceof Error ? err.message : 'That animation did not work.') }
      }} />
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
    </div>
  )
}
