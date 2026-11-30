import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const src = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8')
const SCREENS = ['pages/Trace.tsx', 'pages/Homework.tsx', 'pages/Flashcards.tsx', 'components/classroom/DemoSession.tsx']

describe('one shared WordLoop', () => {
  it.each(SCREENS)('%s uses WordLoopView and has no private tracing/fingerspelling sequence', (f) => {
    const code = src(f)
    expect(code).toContain("WordLoopView")
    expect(code).not.toMatch(/LetterTracer|planFingerspell|mode="fingerspell"|praiseFor|letterPraise/)
  })
  it('only the shared view drives the tracer + fingerspelling', () => {
    expect(src('components/WordLoopView.tsx')).toContain('useWordLoop')
    expect(src('lib/wordloop/useWordLoop.ts')).toContain('new WordLoop(')
  })
})
