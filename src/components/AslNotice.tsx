import { useT } from '../lib/i18n/ui'

/** Short reminder that signed words and signer clips are ASL, whichever UI language is chosen. */
export function AslNotice() {
  const t = useT()
  return <p className="muted small-print asl-notice" data-testid="asl-notice">🖐️ {t('Sign videos are in American Sign Language (ASL), whatever language the screen uses.')}</p>
}
