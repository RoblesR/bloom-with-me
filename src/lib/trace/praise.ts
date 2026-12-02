import { applyPraise, praiseTemplate } from '../i18n/praiseLines'

export function praiseFor(word: string): string {
  return applyPraise(praiseTemplate('en'), word)
}
