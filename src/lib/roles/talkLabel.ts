/**
 * The adult "talk" screen (side keyboard) speaks to a child at home or a student at school.
 * Parents/family: "Talk to your child". Staff, teachers, BIIs (all staff-type roles) and admins: "Talk to your student".
 * Someone who is both a parent and staff gets the staff wording. Signed out: the family wording.
 */
export const TALK_CHILD = 'Talk to your child'
export const TALK_STUDENT = 'Talk to your student'
export function talkLabel(s: { signedIn: boolean; isAdmin?: boolean; isStaff?: boolean; isTeacher?: boolean }): string {
  return s.signedIn && (s.isStaff || s.isTeacher || s.isAdmin) ? TALK_STUDENT : TALK_CHILD
}
