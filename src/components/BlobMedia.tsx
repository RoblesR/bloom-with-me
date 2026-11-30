import { useEffect, useRef, useState } from 'react'

export function useBlobUrl(blob?: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) { setUrl(null); return }
    const u = URL.createObjectURL(blob); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/** Plays a clip, optionally just a time range of a longer session video. */
export function ClipVideo({ src, startSec, endSec, label, playbackRate = 1, autoPlay = true }: { src: string; startSec?: number; endSec?: number; label: string; playbackRate?: number; autoPlay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => { if (ref.current) ref.current.playbackRate = playbackRate }, [playbackRate])
  return (
    <video
      ref={ref}
      src={src}
      muted
      playsInline
      autoPlay={autoPlay}
      controls
      aria-label={label}
      style={{ width: '100%', borderRadius: 16, background: '#000', maxHeight: 360 }}
      onLoadedMetadata={(e) => { e.currentTarget.playbackRate = playbackRate; if (startSec != null) e.currentTarget.currentTime = startSec }}
      onTimeUpdate={(e) => { if (endSec != null && e.currentTarget.currentTime >= endSec) { e.currentTarget.pause(); if (startSec != null) e.currentTarget.currentTime = startSec } }}
    />
  )
}
