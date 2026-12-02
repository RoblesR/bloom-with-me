/** Remember that this device opened classroom big-screen mode, so kids can return to that roster. */
export const LAST_CLASSROOM_KEY = 'bloom:lastClassroomId'

export function rememberClassroom(id: string) {
  if (!id) return
  try { localStorage.setItem(LAST_CLASSROOM_KEY, id) } catch { /* private mode */ }
}

export function lastClassroomId(): string | null {
  try { return localStorage.getItem(LAST_CLASSROOM_KEY) } catch { return null }
}
