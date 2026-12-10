import { useState } from 'react'
import { GrownUpGate } from './GrownUpGate'
import { setAppMode, useAppMode, type AppMode } from '../lib/mode/appMode'

/**
 * Home | School switch in the header. Only shown to a signed-in grown-up, and flipping it asks the grown-up question
 * first (the same times-table check as edit mode), so a child cannot change it by accident.
 */
export function ModeToggle() {
  const mode = useAppMode()
  const [want, setWant] = useState<AppMode | null>(null)
  return (
    <>
      <div className="mode-toggle row" role="group" aria-label="Mode" data-testid="mode-toggle" style={{ gap: 0 }}>
        {(['home', 'school'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={`btn small ${mode === m ? '' : 'secondary'}`}
            onClick={() => { if (m !== mode) setWant(m) }}>{m === 'home' ? 'Home' : 'School'}</button>
        ))}
      </div>
      {want && <GrownUpGate reason={`To switch to ${want === 'home' ? 'Home' : 'School'} mode`} onCancel={() => setWant(null)} onPass={() => { setAppMode(want); setWant(null) }} />}
    </>
  )
}
