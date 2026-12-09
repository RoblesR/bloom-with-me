/**
 * Who may edit or remove talk-board phrases (and reset the starter phrases): signed-in grown-up
 * accounts only. That is a parent/family account, a teacher, staff, or an admin. A signer account that
 * has none of those roles has no edit rights outside sign clips, so it does not get board edits.
 * Signed-out visitors and kids (a child profile, kids sign-in) can use the board but never edit it.
 */
export function canManageBoard(s: { signedIn: boolean; isAdmin?: boolean; isStaff?: boolean; isTeacher?: boolean; isSigner?: boolean }): boolean {
  if (!s.signedIn) return false
  if (s.isSigner && !s.isAdmin && !s.isStaff && !s.isTeacher) return false
  return true
}
