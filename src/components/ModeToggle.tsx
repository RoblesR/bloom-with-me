import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { GrownUpGate } from './GrownUpGate'
import { setAppMode, useAppMode, type AppMode } from '../lib/mode/appMode'

/**
 * Homework | School switch in the header. Only shown to a signed-in grown-up, and flipping it asks the grown-up question
 * first (the same times-table check as edit mode), so a child cannot change it by accident.
 *  - School: the child is at school.
 *  - Homework: the parents picked the child up; the child is at home and ready for the teacher's assignments, so switching
 *    to Homework opens the Homework page.
 * "Home" is only the nav tab that goes back to the home screen; this switch never says Home.
 */
export const MODE_LABEL: Record<AppMode, string> = { home: 'Homework', school: 'School' }
const MODE_HINT: Record<AppMode, string> = { home: "Homework: at home, doing the teacher's assignments", school: 'School: at school' }

export function ModeToggle() {
  const mode = useAppMode()
  const [want, setWant] = useState<AppMode | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const pass = () => {
    if (!want) return
    setAppMode(want)
    setWant(null)
    // Homework means the child is home and ready for the teacher's assignments: open Homework.
    if (want === 'home' && location.pathname !== '/homework') navigate('/homework')
  }
  return (
    <>
      <div className="mode-toggle row" role="group" aria-label="Homework or School mode" data-testid="mode-toggle" style={{ gap: 0 }}>
        {(['home', 'school'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={`btn small ${mode === m ? '' : 'secondary'}`}
            onClick={() => { if (m !== mode) setWant(m) }} title={MODE_HINT[m]}>{MODE_LABEL[m]}</button>
        ))}
      </div>
      {want && <GrownUpGate reason={`To switch to ${MODE_LABEL[want]} mode`} onCancel={() => setWant(null)} onPass={pass} />}
    </>
  )
}
