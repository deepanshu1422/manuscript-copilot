import { describe, expect, it } from 'vitest'
import { verifyClaim } from '../shared/verifier'
import { bookTextMap } from '../shared/book'
import type { Book, Verification } from '../shared/types'
import book from '../data/chapters.json'
import bible from '../fixtures/bible.json'
import storyboard from '../fixtures/storyboard.json'

// Regression guard: every claim the UI shows as verified must still verify against the committed manuscript.
describe('committed fixtures', () => {
  const texts = bookTextMap(book as Book)
  const shown: Verification[] = [
    ...bible.characters.flatMap((c) => [...c.traits, ...c.relationships].map((t) => t.verification as Verification)),
    ...Object.values(storyboard).flatMap((beats) => beats.map((b) => b.verification as Verification)),
  ].filter((v) => v.status === 'verified')

  it('has a substantial number of verified claims', () => {
    expect(shown.length).toBeGreaterThan(200)
  })

  it('every verified claim re-verifies from its quotes', () => {
    for (const v of shown) {
      const re = verifyClaim(v.evidence.map((e) => ({ chapter: e.foundIn ?? e.chapter, quote: e.quote })), texts)
      expect(re.status, v.evidence[0]?.quote).not.toBe('rejected')
    }
  })
})
