import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react'
import { compressImage } from '../lib/board/compressImage'
import { mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'
import { getParentPhoto, resetParentPhoto, saveParentPhoto, type ParentRole } from '../lib/cards/parentPhotos'
import type { ChildProfile } from '../lib/profile/types'

function ParentSlot({ child, role }: { child: ChildProfile; role: ParentRole }) {
  const who = role === 'mom' ? 'Mom' : 'Dad'
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    let made: string | null = null
    getParentPhoto(child.id, role).then((b) => {
      if (!alive) return
      made = b ? URL.createObjectURL(b) : null
      setUrl(made)
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [child.id, role, v])

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { await saveParentPhoto(child.id, role, await compressImage(f)); setError('') }
    catch (err) { setError(err instanceof Error ? err.message : 'That did not work. Try again.') }
  }

  return (
    <div className="stack parent-photo-slot" data-testid={'parent-photo-' + role} style={{ alignItems: 'center', gap: '.3rem', minWidth: 140 }}>
      <strong>{who}</strong>
      {url
        ? <img src={url} alt={child.name + "'s " + who} width={96} height={96} style={{ objectFit: 'contain', borderRadius: 14, background: '#FFEBD2', border: '3px solid #C8922A' }} />
        : <img src={role === 'mom' ? '/cards/mom-card.webp?v=sq2' : '/cards/dad-card.webp?v=sq2'} alt={'Default cartoon ' + who} width={96} height={164} style={{ objectFit: 'contain', borderRadius: 10 }} />}
      <span className="muted small-print">{url ? child.name + "'s own " + who + ' photo' : 'Default cartoon ' + who}</span>
      <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '.3rem' }}>
        <button type="button" className="btn small secondary" onClick={() => camera.current?.click()}>
          {url ? 'Retake ' + who + ' photo' : 'Take ' + who + ' photo'}<span className="sr-only"> for {child.name}</span>
        </button>
        <button type="button" className="btn small" onClick={() => picker.current?.click()}>
          {url ? 'Change ' + who + ' photo' : 'Add ' + who + ' photo'}<span className="sr-only"> for {child.name}</span>
        </button>
        {url && (
          <button type="button" className="btn small secondary" onClick={() => { void resetParentPhoto(child.id, role) }}>
            Reset to default<span className="sr-only"> {who} for {child.name}</span>
          </button>
        )}
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={'Take a photo of ' + child.name + "'s " + who} onChange={onFile} />
      <input ref={picker} type="file" accept="image/*" hidden aria-label={'Choose a picture of ' + child.name + "'s " + who} onChange={onFile} />
      {error && <p role="alert" style={{ color: 'var(--coral)', fontWeight: 700, margin: 0 }}>{error}</p>}
    </div>
  )
}

/** A grown-up adds each student's own Mom and Dad photos. Saved per student and synced privately within the family account. */
export function ParentPhotosEditor({ child }: { child: ChildProfile }) {
  return (
    <fieldset className="card stack parent-photos-editor" style={{ padding: '.6rem' }} data-testid="parent-photos-editor">
      <legend style={{ fontWeight: 700 }}>{child.name}'s Mom &amp; Dad</legend>
      <p className="muted small-print" style={{ margin: 0 }}>
        Add a photo of {child.name}'s real mom and dad. They show on the MOM and DAD cards only when {child.name} is using Bloom. Photos stay on this device.
      </p>
      <div className="row" style={{ justifyContent: 'center', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <ParentSlot child={child} role="mom" />
        <ParentSlot child={child} role="dad" />
      </div>
    </fieldset>
  )
}
