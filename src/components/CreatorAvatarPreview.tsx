import { useEffect, useMemo, useRef, useState } from 'react'
import { AVATAR_MANIFEST, BUILT_IN_AVATARS } from '../lib/sign/avatars'
import { isPlayable } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { effectiveAvatarId, onAvatarChoiceChange, setAvatarChoice } from '../lib/sign/avatarChoice'

const DEFAULT_PREVIEW_ID = 'bloom-boy-cartoon'

export interface AvatarPreviewClip { key: string; label: string; videoUrl: string }

/** Short button label for a clip: "FS-A" -> "A", otherwise the gloss (language prefix dropped). */
export function clipLabel(gloss: string): string {
  const g = gloss.includes(':') ? gloss.slice(gloss.indexOf(':') + 1) : gloss
  return g.startsWith('FS-') ? g.slice(3) : g
}

/** This avatar's clips that the app would actually play (same playback policy as the sign player), letters A–Z first, then words. */
export function playablePreviewClips(avatarId: string, clips: readonly SignClip[] = AVATAR_MANIFEST.clips): AvatarPreviewClip[] {
  const seen = new Set<string>()
  const out: AvatarPreviewClip[] = []
  for (const c of clips) {
    if (c.avatar?.avatarId !== avatarId || c.kind === 'diagram' || !isPlayable(c)) continue
    const label = clipLabel(c.gloss)
    if (seen.has(label)) continue
    seen.add(label)
    out.push({ key: c.gloss, label, videoUrl: c.videoUrl })
  }
  const isLetter = (s: string) => /^[A-Z]$/i.test(s)
  return out.sort((a, b) => {
    if (isLetter(a.label) !== isLetter(b.label)) return isLetter(a.label) ? -1 : 1
    return a.label.localeCompare(b.label)
  })
}

/**
 * Admin/creator preview on My signer: lists the four built-in avatars with how many clips are live, and plays any
 * live clip right here so the creator can check every sign. Tapping an avatar also makes it the active signer
 * (saved for the picked kid, or for this device when no kid is picked), the same as the kid-facing picker.
 */
export function CreatorAvatarPreview({ childId = null }: { childId?: string | null }) {
  const byAvatar = useMemo(() => new Map(BUILT_IN_AVATARS.map((a) => [a.id, playablePreviewClips(a.id)])), [])
  const [avatarId, setAvatarId] = useState<string>(DEFAULT_PREVIEW_ID)
  useEffect(() => {
    let alive = true
    const load = () => { effectiveAvatarId(childId).then((id) => { if (alive && BUILT_IN_AVATARS.some((a) => a.id === id)) setAvatarId(id) }).catch(() => {}) }
    load()
    const off = onAvatarChoiceChange(load)
    return () => { alive = false; off() }
  }, [childId])
  const choose = (id: string) => { setAvatarId(id); setClipKey(null); setAvatarChoice(childId, id).catch(() => {}) }
  const [clipKey, setClipKey] = useState<string | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const avatar = BUILT_IN_AVATARS.find((a) => a.id === avatarId) ?? BUILT_IN_AVATARS[0]
  const clips = byAvatar.get(avatar.id) ?? []
  const clip = clips.find((c) => c.key === clipKey) ?? null

  useEffect(() => {
    const v = video.current
    if (!v || !clip) return
    v.muted = true
    const p = v.play()
    if (p && typeof p.catch === 'function') p.catch(() => {})
  }, [clip])

  const replay = () => {
    const v = video.current
    if (!v) return
    v.currentTime = 0
    const p = v.play()
    if (p && typeof p.catch === 'function') p.catch(() => {})
  }

  return (
    <section className="stack creator-preview" aria-labelledby="creator-preview-title" data-testid="creator-preview">
      <div className="row" style={{ alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
        <span className="badge creator-badge" data-testid="creator-preview-badge">Creator preview</span>
        <h2 id="creator-preview-title" style={{ margin: 0 }}>Check avatar signs</h2>
      </div>
      <p className="muted small-print" style={{ margin: 0 }}>Only Bloom admins see this. Tap an avatar, then tap a letter or word to play its clip here. Tapping an avatar also makes it the signer.</p>
      <div className="row creator-avatar-grid" role="radiogroup" aria-label="Avatar to preview">
        {BUILT_IN_AVATARS.map((a) => {
          const n = byAvatar.get(a.id)?.length ?? 0
          return (
            <button key={a.id} type="button" role="radio" aria-checked={avatar.id === a.id} data-testid="creator-avatar" data-avatar={a.id}
              className={`choice-btn avatar-option${avatar.id === a.id ? ' is-chosen' : ''}`}
              onClick={() => choose(a.id)}>
              <img src={a.image} alt={a.alt} width={80} height={80} decoding="async" />
              <span className="choice-label">{a.name}</span>
              <span className={`badge${n === 0 ? ' is-soon' : ''}`} data-testid="creator-clip-count">{n === 0 ? 'No clips yet' : `${n} clip${n === 1 ? '' : 's'} live`}</span>
              {avatar.id === a.id && <span className="badge" data-testid="creator-avatar-chosen">✓ Selected</span>}
            </button>
          )
        })}
      </div>

      <h3 style={{ margin: 0 }} data-testid="creator-selected-name">{avatar.name}</h3>
      {clips.length === 0 ? (
        <p className="muted" data-testid="creator-no-clips" style={{ margin: 0 }}>No live clips for {avatar.name} yet.</p>
      ) : (
        <div className="creator-clip-grid" role="group" aria-label={`Live clips for ${avatar.name}`} data-testid="creator-clip-grid">
          {clips.map((c) => (
            <button key={c.key} type="button" className={`creator-clip-btn${clip?.key === c.key ? ' is-chosen' : ''}`}
              aria-pressed={clip?.key === c.key} aria-label={`Play ${avatar.name} ${c.label}`} data-testid="creator-clip" data-clip={c.label}
              onClick={() => { if (clip?.key === c.key) replay(); else setClipKey(c.key) }}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="creator-player" data-testid="creator-player">
        {clip ? (
          <>
            <video key={clip.videoUrl} ref={video} src={clip.videoUrl} muted playsInline controls preload="auto" data-testid="creator-video"
              aria-label={`${avatar.name} signing ${clip.label}`} />
            <div className="row" style={{ justifyContent: 'center', gap: '.5rem', alignItems: 'center' }}>
              <strong data-testid="creator-now-playing">{avatar.name}: {clip.label}</strong>
              <button type="button" className="btn secondary" onClick={replay} data-testid="creator-replay">↻ Replay</button>
            </div>
          </>
        ) : (
          <p className="muted" style={{ margin: 0 }}>{clips.length ? 'Tap a letter or word above to play it.' : ''}</p>
        )}
      </div>
    </section>
  )
}
