/** Fires `onIdle` once after `ms` with no activity. `poke()` on every tap/key restarts the countdown. */
export class InactivityTimer {
  private handle: ReturnType<typeof setTimeout> | null = null
  private readonly ms: number
  private readonly onIdle: () => void
  constructor(ms: number, onIdle: () => void) { this.ms = ms; this.onIdle = onIdle }
  start(): void { this.poke() }
  poke(): void {
    if (this.handle) clearTimeout(this.handle)
    this.handle = setTimeout(() => { this.handle = null; this.onIdle() }, this.ms)
  }
  stop(): void { if (this.handle) clearTimeout(this.handle); this.handle = null }
  get running(): boolean { return this.handle !== null }
}

export const DEFAULT_IDLE_MS = 90_000
