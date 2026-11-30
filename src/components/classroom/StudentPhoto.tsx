import { useEffect, useState } from 'react'
import type { ClassroomBackend } from '../../lib/classroom/backend'
import type { RosterStudent } from '../../lib/classroom/types'

export function StudentPhoto({ student, backend, size }: { student: RosterStudent; backend: ClassroomBackend; size: number | string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true, made: string | null = null
    backend.photoUrl(student).then((u) => { if (alive) { made = u; setUrl(u) } else if (u) URL.revokeObjectURL(u) }).catch(() => {})
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [student, backend])
  const style = { width: size, height: size }
  return url
    ? <img className="student-photo" src={url} alt="" style={style} />
    : <span className="student-photo student-initial" style={style} aria-hidden="true">{student.displayName.slice(0, 1).toUpperCase()}</span>
}
