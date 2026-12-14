import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WordLoop, sayable, type StepContext, type WordLoopDeps } from './wordLoop'

/**
 * Fake media: every step takes `dur` virtual ms (or never ends, for "hung" steps) and the log
 * records start/end with virtual timestamps, so we can assert exact order and no overlap.
 */
function harness(opts: { dur?: (kind: string, arg: string) => number | null } = {}) {
  const log: string[] = []
  const timeline: { ev: 'start' | 'end'; step: string; t: number; speed: number }[] = []
  let active = 0, maxActive = 0
  const t0 = Date.now()
  const run = (kind: string, arg: string, ctx: StepContext) => new Promise<void>((resolve) => {
    const step = `${kind}:${arg}`
    active++; maxActive = Math.max(maxActive, active)
    log.push(step)
    timeline.push({ ev: 'start', step, t: Date.now() - t0, speed: ctx.speed })
    const finish = () => { active--; timeline.push({ ev: 'end', step, t: Date.now() - t0, speed: ctx.speed }); resolve() }
    const d = opts.dur ? opts.dur(kind, arg) : 100
    let done = false
    const once = () => { if (!done) { done = true; finish() } }
    if (d !== null) setTimeout(once, d)
    ctx.signal.addEventListener('abort', once, { once: true })
  })
  const deps: WordLoopDeps = {
    fingerspellLetter: (l, i, ctx) => run('fingerspell', `${l}${i}`, ctx),
    playWordSign: (w, ctx) => run('sign', w, ctx),
    speak: (text, ctx) => run('speak', text, ctx),
  }
  return { deps, log, timeline, get maxActive() { return maxActive } }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const traceAll = async (loop: WordLoop) => {
  const n = loop.state.letters.length
  for (let i = 0; i < n; i++) loop.letterTraced()
  await vi.runAllTimersAsync()
}

describe('WordLoop step order', () => {
  it('APPLE: trace every letter first, then fingerspell A-P-P-L-E, praise, word sign, say the word', async () => {
    const h = harness()
    const phases: string[] = []
    const done = vi.fn()
    const loop = new WordLoop('APPLE', h.deps, { pauseMs: 300, onChange: (s) => phases.push(`${s.phase}:${s.index}`), onComplete: done })
    expect(loop.state.phase).toBe('trace')
    for (let i = 0; i < 4; i++) loop.letterTraced()
    await vi.runAllTimersAsync()
    // nothing is fingerspelled, signed or spoken while tracing
    expect(h.log).toEqual([])
    expect(loop.state).toMatchObject({ phase: 'trace', index: 4, traced: 4 })
    loop.letterTraced()
    await vi.runAllTimersAsync()
    expect(h.log).toEqual([
      'fingerspell:A0', 'fingerspell:P1', 'fingerspell:P2', 'fingerspell:L3', 'fingerspell:E4',
      'speak:You just spelled apple, great job!',
      'sign:APPLE',
      'speak:Apple',
    ])
    expect(phases).toEqual(['trace:1', 'trace:2', 'trace:3', 'trace:4', 'trace:5',
      'fingerspell:0', 'fingerspell:1', 'fingerspell:2', 'fingerspell:3', 'fingerspell:4', 'praise:5', 'sign:5', 'say:5', 'done:5'])
    expect(done).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenCalledWith('APPLE', 1)
  })

  it('each step starts only after the previous one ended (no overlap), with the parent pause between steps', async () => {
    const h = harness()
    const loop = new WordLoop('CAT', h.deps, { pauseMs: 500 })
    await traceAll(loop)
    expect(h.maxActive).toBe(1)
    const tl = h.timeline
    for (let k = 1; k < tl.length; k += 2) {
      expect(tl[k - 1].ev).toBe('start'); expect(tl[k].ev).toBe('end'); expect(tl[k].step).toBe(tl[k - 1].step)
      if (k + 1 < tl.length) expect(tl[k + 1].t).toBeGreaterThanOrEqual(tl[k].t)
    }
    const startOf = (s: string) => tl.find((e) => e.ev === 'start' && e.step === s)!.t
    const endOf = (s: string) => tl.find((e) => e.ev === 'end' && e.step === s)!.t
    expect(startOf('speak:You just spelled cat, great job!') - endOf('fingerspell:T2')).toBe(500)
    expect(startOf('sign:CAT') - endOf('speak:You just spelled cat, great job!')).toBe(500)
    expect(startOf('speak:Cat') - endOf('sign:CAT')).toBe(500)
  })

  it('repeated letters are each fingerspelled, in place (B-O-O-K, M-O-M)', async () => {
    const h = harness()
    await traceAll(new WordLoop('BOOK', h.deps, { pauseMs: 0 }))
    expect(h.log.filter((s) => s.startsWith('fingerspell'))).toEqual(['fingerspell:B0', 'fingerspell:O1', 'fingerspell:O2', 'fingerspell:K3'])
    const m = harness()
    const idx: number[] = []
    const loop = new WordLoop('mom', m.deps, { pauseMs: 0, onChange: (s) => { if (s.phase === 'fingerspell') idx.push(s.index) } })
    await traceAll(loop)
    expect(idx).toEqual([0, 1, 2])
    expect(m.log).toEqual(['fingerspell:M0', 'fingerspell:O1', 'fingerspell:M2', 'speak:You just spelled mom, great job!', 'sign:MOM', 'speak:Mom'])
  })

  it('a clip that never reports "ended" (missing/broken media) times out and the sequence continues in order', async () => {
    const h = harness({ dur: (k, a) => (a === 'P1' || k === 'sign' ? null : 100) })
    const loop = new WordLoop('APPLE', h.deps, { pauseMs: 0, letterTimeoutMs: 2000, signTimeoutMs: 3000 })
    await traceAll(loop)
    expect(h.log).toEqual(['fingerspell:A0', 'fingerspell:P1', 'fingerspell:P2', 'fingerspell:L3', 'fingerspell:E4', 'speak:You just spelled apple, great job!', 'sign:APPLE', 'speak:Apple'])
    const tl = h.timeline
    const span = (s: string) => tl.find((e) => e.ev === 'end' && e.step === s)!.t - tl.find((e) => e.ev === 'start' && e.step === s)!.t
    expect(span('fingerspell:P1')).toBe(2000) // timeout fallback, step told to stop
    expect(span('sign:APPLE')).toBe(3000)
    expect(h.maxActive).toBe(1)
    expect(loop.state.phase).toBe('done')
  })

  it('slow mode stretches pauses and timeouts and passes the speed to media', async () => {
    const normal = harness({ dur: (k) => (k === 'sign' ? null : 100) })
    await traceAll(new WordLoop('NO', normal.deps, { pauseMs: 400, signTimeoutMs: 1000 }))
    const slow = harness({ dur: (k) => (k === 'sign' ? null : 100) })
    await traceAll(new WordLoop('NO', slow.deps, { pauseMs: 400, signTimeoutMs: 1000, speed: 0.5 }))
    expect(slow.log).toEqual(normal.log) // same order
    const gap = (h: ReturnType<typeof harness>, a: string, b: string) =>
      h.timeline.find((e) => e.ev === 'start' && e.step === b)!.t - h.timeline.find((e) => e.ev === 'end' && e.step === a)!.t
    const span = (h: ReturnType<typeof harness>, s: string) =>
      h.timeline.find((e) => e.ev === 'end' && e.step === s)!.t - h.timeline.find((e) => e.ev === 'start' && e.step === s)!.t
    expect(gap(normal, 'sign:NO', 'speak:No')).toBe(400)
    expect(gap(slow, 'sign:NO', 'speak:No')).toBe(800)
    expect(span(normal, 'sign:NO')).toBe(1000)
    expect(span(slow, 'sign:NO')).toBe(2000)
    expect(slow.timeline.every((e) => e.speed === 0.5)).toBe(true)
  })

  it('replay runs steps 2-5 again (no re-tracing), only after tracing, and never overlaps a run in progress', async () => {
    const h = harness()
    const done = vi.fn()
    const loop = new WordLoop('UP', h.deps, { pauseMs: 0, onComplete: done })
    loop.replay() // ignored: not traced yet
    await vi.runAllTimersAsync()
    expect(h.log).toEqual([])
    await traceAll(loop)
    const first = [...h.log]
    h.log.length = 0
    loop.replay()
    await vi.advanceTimersByTimeAsync(150) // mid-run (second letter)
    loop.replay() // restart: the current step is stopped first
    await vi.runAllTimersAsync()
    expect(first).toEqual(['fingerspell:U0', 'fingerspell:P1', 'speak:You just spelled up, great job!', 'sign:UP', 'speak:Up'])
    expect(h.log.slice(-5)).toEqual(first)
    expect(h.maxActive).toBe(1)
    expect(done.mock.calls.map((c) => c[1])).toEqual([1, 2])
  })

  it('cancel() stops everything; restart() goes back to tracing', async () => {
    const h = harness()
    const loop = new WordLoop('HI', h.deps, { pauseMs: 0 })
    loop.letterTraced(); loop.letterTraced()
    await vi.advanceTimersByTimeAsync(50)
    loop.cancel()
    await vi.runAllTimersAsync()
    expect(h.log).toEqual(['fingerspell:H0'])
    loop.restart()
    expect(loop.state).toMatchObject({ phase: 'trace', index: 0, traced: 0 })
  })

  it('ignores non-letters and speaks a friendly form', () => {
    expect(new WordLoop('thank you!', harness().deps).state.letters.join('')).toBe('THANKYOU')
    expect(sayable('THANK YOU')).toBe('Thank you')
  })
})

describe('WordLoop, two languages', () => {
  /** Harness that records the language of every step. */
  function biHarness() {
    const log: string[] = []
    let active = 0, maxActive = 0
    const run = (step: string, ctx: StepContext) => new Promise<void>((resolve) => {
      active++; maxActive = Math.max(maxActive, active); log.push(step)
      const t = setTimeout(() => { active--; resolve() }, 100)
      ctx.signal.addEventListener('abort', () => { clearTimeout(t); active--; resolve() }, { once: true })
    })
    const deps: WordLoopDeps = {
      fingerspellLetter: (l, i, ctx, lang) => run(`fs-${lang}:${l}${i}`, ctx),
      playWordSign: (w, ctx, lang) => run(`sign-${lang}:${w}`, ctx),
      speak: (text, ctx, lang) => run(`say-${lang}:${text}`, ctx),
    }
    return { deps, log, get maxActive() { return maxActive } }
  }
  const texts = {
    letter: (l: string, lang: string) => (lang === 'es' ? ({ A: 'a', P: 'pe', L: 'ele', E: 'e' } as Record<string, string>)[l] : l),
    praise: (w: string, lang: string) => (lang === 'es' ? `¡Acabas de deletrear ${w.toLowerCase()}!` : `You just spelled ${w.toLowerCase()}, great job!`),
    say: (w: string, lang: string) => (lang === 'es' ? (w === 'APPLE' ? 'Manzana' : null) : sayable(w)),
  }

  it('APPLE, EN+ES: letters said EN then ES while tracing; ASL fingerspell once; praise EN, ES; ASL sign once; word EN, ES', async () => {
    const h = biHarness()
    let activeLang = 'en'
    const loop = new WordLoop('APPLE', h.deps, { pauseMs: 200, languages: () => ['en', 'es'], activeLanguage: () => activeLang, texts, announceLetters: true })
    for (let i = 0; i < 5; i++) { loop.letterTraced(); loop.letterTraced() /* ignored while announcing */; await vi.runAllTimersAsync() }
    expect(h.log).toEqual([
      'say-en:A', 'say-es:a', 'say-en:P', 'say-es:pe', 'say-en:P', 'say-es:pe', 'say-en:L', 'say-es:ele', 'say-en:E', 'say-es:e',
      'fs-en:A0', 'fs-en:P1', 'fs-en:P2', 'fs-en:L3', 'fs-en:E4',
      'say-en:You just spelled apple, great job!', 'say-es:¡Acabas de deletrear apple!',
      'sign-en:APPLE',
      'say-en:Apple', 'say-es:Manzana',
    ])
    expect(h.maxActive).toBe(1) // nothing ever overlaps
    expect(loop.state).toMatchObject({ phase: 'done', runs: 1, langs: ['en', 'es'] })

    // afterwards: a plain replay says every language that's on (English, then Spanish, each after the one before ended); signs stay a single ASL pass
    h.log.length = 0
    activeLang = 'es'
    loop.replay(); await vi.runAllTimersAsync()
    expect(h.log).toEqual([
      'fs-en:A0', 'fs-en:P1', 'fs-en:P2', 'fs-en:L3', 'fs-en:E4',
      'say-en:You just spelled apple, great job!', 'say-es:¡Acabas de deletrear apple!', 'sign-en:APPLE', 'say-en:Apple', 'say-es:Manzana',
    ])
    expect(h.maxActive).toBe(1)
    h.log.length = 0
    loop.replay('es'); await vi.runAllTimersAsync()
    expect(h.log).toEqual(['fs-es:A0', 'fs-es:P1', 'fs-es:P2', 'fs-es:L3', 'fs-es:E4', 'say-es:¡Acabas de deletrear apple!', 'sign-es:APPLE', 'say-es:Manzana'])
    h.log.length = 0
    loop.replay('en'); await vi.runAllTimersAsync()
    expect(h.log).toEqual(['fs-en:A0', 'fs-en:P1', 'fs-en:P2', 'fs-en:L3', 'fs-en:E4', 'say-en:You just spelled apple, great job!', 'sign-en:APPLE', 'say-en:Apple'])

    // "trace again" (the next loop) presents both spoken languages again, still one ASL sign pass
    h.log.length = 0
    loop.restart()
    for (let i = 0; i < 5; i++) { loop.letterTraced(); await vi.runAllTimersAsync() }
    expect(h.log.filter((s) => s.startsWith('sign-'))).toEqual(['sign-en:APPLE'])
  })

  it('when SIGN_LANGUAGE_FOLLOWS_SPOKEN is on, fingerspell and word-sign run in each spoken language\'s sign language', async () => {
    const h = biHarness()
    const loop = new WordLoop('APPLE', h.deps, { pauseMs: 0, languages: () => ['en', 'es'], texts, signLanguageFollowsSpoken: true })
    for (let i = 0; i < 5; i++) loop.letterTraced()
    await vi.runAllTimersAsync()
    expect(h.log.filter((s) => s.startsWith('fs-') || s.startsWith('sign-') || s.includes('spelled') || s.includes('deletrear') || s.startsWith('say-en:Apple') || s.startsWith('say-es:Manzana'))).toEqual([
      'fs-en:A0', 'fs-en:P1', 'fs-en:P2', 'fs-en:L3', 'fs-en:E4',
      'fs-es:A0', 'fs-es:P1', 'fs-es:P2', 'fs-es:L3', 'fs-es:E4',
      'say-en:You just spelled apple, great job!', 'say-es:¡Acabas de deletrear apple!',
      'sign-en:APPLE', 'sign-es:APPLE',
      'say-en:Apple', 'say-es:Manzana',
    ])
  })

  it('a word with no translation skips the second-language word only (praise still runs in both; the sign is ASL once)', async () => {
    const h = biHarness()
    const loop = new WordLoop('PE', h.deps, { pauseMs: 0, languages: () => ['en', 'es'], texts })
    loop.letterTraced(); loop.letterTraced(); await vi.runAllTimersAsync()
    expect(h.log).toEqual(['fs-en:P0', 'fs-en:E1', 'say-en:You just spelled pe, great job!', 'say-es:¡Acabas de deletrear pe!', 'sign-en:PE', 'say-en:Pe'])
  })

  it('the praise in both languages comes before the first sign video, and the second language follows each English utterance', async () => {
    const h = biHarness()
    const loop = new WordLoop('APPLE', h.deps, { pauseMs: 0, languages: () => ['en', 'es'], texts })
    for (let i = 0; i < 5; i++) loop.letterTraced()
    await vi.runAllTimersAsync()
    const firstSign = h.log.findIndex((s) => s.startsWith('sign-'))
    expect(h.log.slice(0, firstSign).filter((s) => s.includes('spelled') || s.includes('deletrear'))).toHaveLength(2)
    for (const [i, s] of h.log.entries()) if (s.startsWith('say-en:')) expect(h.log[i + 1]).toMatch(/^say-es:/)
  })

  it('slow mode with two languages stretches every pause (and the gap between languages)', async () => {
    const h = biHarness()
    const t0 = Date.now()
    const loop = new WordLoop('A', h.deps, { pauseMs: 400, speed: 0.5, languages: () => ['en', 'zh'], texts: { ...texts, say: (w, l) => (l === 'zh' ? '苹果' : sayable(w)) } })
    loop.letterTraced(); await vi.runAllTimersAsync()
    // steps: fs-en (ASL once), praise en, praise zh, sign-en (ASL once), say en, say zh = 6 x 100ms
    // pauses at 0.5x: 3 x 400/0.5 (after fingerspell, after praise, after sign)
    //               + 2 x 250/0.5 (gap between languages for praise and word)
    expect(Date.now() - t0).toBe(6 * 100 + 3 * 800 + 2 * 500)
    expect(h.log.map((s) => s.split(':')[0])).toEqual(['fs-en', 'say-en', 'say-zh', 'sign-en', 'say-en', 'say-zh'])
  })
})
