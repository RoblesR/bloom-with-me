import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

describe('Trace & Sign / Homework square flashcard frame', () => {
  it('no longer shrinks the square card with the Dec 21 50cqw / 100cqh caps', () => {
    expect(css).not.toMatch(/\.flip-word-card \{[^}]*max-height:\s*calc\(50cqw/)
    expect(css).not.toMatch(/width:\s*min\(100%,\s*100cqh\)/)
  })

  it('sizes the square card to the same height as the signer on tablets and phones', () => {
    expect(css).toMatch(/@media \(orientation: landscape\) and \(min-height: 501px\)[\s\S]*?\.flip-word-card \{[\s\S]*?height: min\(100cqh, calc\(\(100cqw - 1\.2rem\) \/ 1\.75\)\)/)
    expect(css).toMatch(/@media \(orientation: portrait\) and \(min-width: 701px\)[\s\S]*?\.flip-word-card \{[\s\S]*?height: min\(100cqh, calc\(\(100cqw - 1rem\) \/ 1\.75\)\)/)
    expect(css).toMatch(/@media \(orientation: portrait\) and \(max-width: 700px\), \(orientation: landscape\) and \(max-height: 500px\)[\s\S]*?\.flip-word-card \{[\s\S]*?height: min\(100cqh, calc\(\(100cqw - \.5rem\) \/ 1\.75\)\)/)
    expect(css).toMatch(/aspect-ratio: 1 \/ 1/)
  })

  it('keeps the full square card art visible without cropping the gold border or neon title', () => {
    expect(css).toMatch(/\.wordloop \.word-card \.word-card-art > img:not\(\[aria-hidden="true"\]\) \{ object-fit: contain !important; \}/)
    expect(css).toMatch(/\.wordloop \.flip-word-card \.word-card-art > img:not\(\[aria-hidden="true"\]\) \{ object-fit: contain !important; \}/)
  })

  it('leaves the compact single-row top bar and More dropdown rules untouched', () => {
    expect(css).toMatch(/The More drop-down is a sibling of the scrolling row/)
    expect(css).toMatch(/\.topbar-inner \{[\s\S]*flex-wrap: nowrap/)
    expect(css).toMatch(/\.topbar-more-panel > \.topbar-tools/)
  })
})
