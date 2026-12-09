import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { planSigns } from '../lib/sign/signSource'
import { DEFAULT_SIGN_LANGUAGE, type SignLanguageCode } from '../lib/i18n/languages'
import { familyClipVersion, getFamilyClip, hideFamilyClip, onFamilyClipsChange, restoreFamilyClip, saveFamilyClip } from '../lib/sign/familyClips'
import { isCardLocked } from '../lib/board/cardMedia'
import { isGrownUpMode, requestEdit } from '../lib/board/boardAccess'
import { useGrownUpAccount } from './CardPictureControls'

/**
 * Grown-up controls for the sign on a flashcard: delete the sign for this family, record or upload a new one
 * with the device camera, and restore the shared library sign. Only this family's copy changes.
 */
export function FamilySignControls({ text, lockKey, signLanguage = DEFAULT_SIGN_LANGUAGE }: { text: string; lockKey: string; signLanguage?: SignLanguageCode }) {
  const grownUp = useGrownUpAccount()
  const v = useSyncExternalStore(onFamilyClipsChange, familyClipVersion, familyClipVersion)
  const [glosses, setGlosses] = useState<string[]>([])
  const [state, setState] = useState<Record<string, 'own' | 'hidden' | 'library'>>({})
  const [locked, setLocked] = useState(false)
  const [error, setError] = useState('')
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    let alive = true
    planSigns(text, undefined, signLanguage).then(async (plan) => {
      const gs = [...new Set(plan.gloss.tokens.filter((t) => !t.fingerspell).map((t) => t.gloss))]
      const st: Record<string, 'own' | 'hidden' | 'library'> = {}
      for (const g of gs) { const r = await getFamilyClip(g, signLanguage); st[g] = r?.hidden ? 'hidden' : r?.blob ? 'own' : 'library' }
      const l = await isCardLocked(lockKey)
      if (alive) { setGlosses(gs); setState(st); setLocked(l) }
    })
    return () => { alive = false }
  }, [text, signLanguage, lockKey, v])

  if (!grownUp || glosses.length === 0) return null
  const guard = (fn: () => void) => () => requestEdit(fn)

  return (
    <div className="stack family-sign-controls" style={{ gap: '.3rem' }} data-testid="family-sign-controls">
      {locked ? (
        <p className="muted small-print" style={{ margin: 0 }}>🔒 This card is locked, so its sign can't be changed. Unlock the picture first.</p>
      ) : glosses.map((g) => {
        const st = state[g] ?? 'library'
        return (
          <div key={g} className="row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            {glosses.length > 1 && <span className="muted small-print">Sign: {g.toLowerCase()}</span>}
            {st === 'hidden' ? (
              <button type="button" className="btn small secondary" onClick={guard(() => { void restoreFamilyClip(g, signLanguage) })}>Restore the original sign</button>
            ) : (
              <>
                <button type="button" className="btn small secondary" onClick={guard(() => inputs.current[g]?.click())}>
                  {st === 'own' ? 'Record or upload a new sign' : 'Record or upload a sign'}
                </button>
                <button type="button" className="btn small secondary" onClick={guard(() => { void hideFamilyClip(g, signLanguage) })}>
                  {st === 'own' ? 'Delete my sign' : 'Delete sign (only for my family)'}
                </button>
                {st === 'own' && <button type="button" className="btn small secondary" onClick={guard(() => { void restoreFamilyClip(g, signLanguage) })}>Use the original sign</button>}
              </>
            )}
            <input ref={(el) => { inputs.current[g] = el }} type="file" accept="video/*" capture="user" hidden aria-label={`Sign video for ${g.toLowerCase()}`} onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ''
              if (!f || !isGrownUpMode()) return
              try { await saveFamilyClip(g, f, signLanguage); setError('') } catch (err) { setError(err instanceof Error ? err.message : 'That video did not work.') }
            }} />
          </div>
        )
      })}
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
    </div>
  )
}
