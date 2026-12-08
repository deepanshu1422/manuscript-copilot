import { describe, expect, it } from 'vitest'
import { findQuote, overlaps, tokenLevenshtein, tokenize } from '../shared/spans'

const text = '“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?”'

describe('span matching', () => {
  it('tokenizes with offsets into the original string', () => {
    const t = tokenize(text)
    expect(t[0]).toMatchObject({ t: 'my' })
    expect(text.slice(t[2].start, t[2].end)).toBe('Mr')
  })

  it('finds an exact quote regardless of quotes, case and punctuation', () => {
    const m = findQuote(text, '"my dear mr bennet" said his lady')!
    expect(m.method).toBe('exact')
    expect(text.slice(m.start, m.end)).toBe('My dear Mr. Bennet,” said his lady')
  })

  it('accepts a small transcription slip as a fuzzy match', () => {
    const m = findQuote(text, 'have you heard that Netherfield Hall is let at last')!
    expect(m.method).toBe('fuzzy')
    expect(m.score).toBeGreaterThanOrEqual(0.85)
    expect(text.slice(m.start, m.end)).toContain('Netherfield Park')
  })

  it('rejects paraphrases and short non-exact quotes', () => {
    expect(findQuote(text, 'have you been told the Netherfield estate has finally been rented')).toBeNull()
    expect(findQuote(text, 'my good Mr')).toBeNull()
    expect(findQuote(text, '')).toBeNull()
  })

  it('computes token edit distance and range overlap', () => {
    expect(tokenLevenshtein(['a', 'b', 'c'], ['a', 'x', 'c'])).toBe(1)
    expect(tokenLevenshtein([], ['a'])).toBe(1)
    expect(overlaps(0, 5, 4, 9)).toBe(true)
    expect(overlaps(0, 5, 5, 9)).toBe(false)
  })
})
