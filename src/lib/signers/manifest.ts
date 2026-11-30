import type { SignClip } from '../sign/types'
import { normalizeGloss } from '../sign/gloss'
import type { FeaturedSigner, SignerSession } from './types'

/**
 * Turns featured-signer session clips into sign library entries.
 * Only signers with a SIGNED release contribute clips; withdrawn or pending releases contribute nothing.
 * `resolveUrl` maps a session/clip to a playable URL (object URL for local blobs, or a hosted URL).
 */
export function signerClipsToManifest(
  signers: FeaturedSigner[],
  sessions: SignerSession[],
  resolveUrl: (session: SignerSession, clip: SignerSession['clips'][number]) => string | null,
): SignClip[] {
  const byId = new Map(signers.map((s) => [s.id, s]))
  const out: SignClip[] = []
  for (const session of sessions) {
    const signer = byId.get(session.signerId)
    if (!signer || signer.release.status !== 'signed') continue
    for (const clip of session.clips) {
      const url = resolveUrl(session, clip)
      if (!url || !clip.gloss.trim()) continue
      const gloss = normalizeGloss(clip.gloss)
      out.push({
        gloss,
        videoUrl: url,
        signer: signer.name,
        signerId: signer.id,
        license: `Bloom talent release ${signer.release.version ?? 'v1'}${signer.release.signedOn ? ` (signed ${signer.release.signedOn})` : ''}`,
        source: `Featured signer session: ${session.title}`,
        verified: clip.verified,
        ...(clip.signLanguage && clip.signLanguage !== 'ASL' ? { signLanguage: clip.signLanguage } : {}),
        kind: gloss.startsWith('FS-') ? 'fingerspell' : gloss.startsWith('PHRASE-') ? 'phrase' : 'word',
        startSec: clip.file ? undefined : clip.startSec,
        endSec: clip.file ? undefined : clip.endSec,
      })
    }
  }
  return out
}
