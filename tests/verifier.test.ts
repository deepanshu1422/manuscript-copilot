import { describe, expect, it } from 'vitest'
import { summarize, verifyClaim, verifyEvidence } from '../shared/verifier'

const texts = new Map([
  ['ch1', 'Mr. Bingley was good-looking and gentlemanlike; he had a pleasant countenance, and easy, unaffected manners.'],
  ['ch2', 'Elizabeth, having rather expected to affront him, was amazed at his gallantry.'],
])

describe('hallucination guard', () => {
  it('verifies a verbatim quote and records its span', () => {
    const v = verifyEvidence({ chapter: 'ch1', quote: 'he had a pleasant countenance' }, texts)
    expect(v.status).toBe('verified')
    expect(texts.get('ch1')!.slice(v.start, v.end)).toBe('he had a pleasant countenance')
  })

  it('relocates a quote cited to the wrong chapter', () => {
    const v = verifyEvidence({ chapter: 'ch1', quote: 'was amazed at his gallantry' }, texts)
    expect(v.status).toBe('relocated')
    expect(v.foundIn).toBe('ch2')
  })

  it('rejects claims with invented quotes or no evidence', () => {
    expect(verifyClaim([{ chapter: 'ch1', quote: 'Mr. Bingley had striking green eyes and red hair' }], texts).status).toBe('rejected')
    expect(verifyClaim([], texts).status).toBe('rejected')
  })

  it('rejects a claim if any one of its quotes is fabricated', () => {
    const v = verifyClaim([{ chapter: 'ch1', quote: 'easy, unaffected manners' }, { chapter: 'ch2', quote: 'Elizabeth fell instantly in love' }], texts)
    expect(v.status).toBe('rejected')
    expect(v.reasons[0]).toMatch(/1\/2/)
  })

  it('downgrades to a warning when the evidence never names the entity', () => {
    const v = verifyClaim([{ chapter: 'ch2', quote: 'was amazed at his gallantry' }], texts, { entityNames: ['Mr. Darcy'], groundingWindow: 10 })
    expect(v.status).toBe('warning')
    const ok = verifyClaim([{ chapter: 'ch2', quote: 'was amazed at his gallantry' }], texts, { entityNames: ['Elizabeth Bennet'] })
    expect(ok.status).toBe('verified')
  })

  it('summarizes verdicts', () => {
    const s = summarize([verifyClaim([{ chapter: 'ch1', quote: 'pleasant countenance' }], texts), verifyClaim([], texts)])
    expect(s).toMatchObject({ claims: 2, verified: 1, rejected: 1, quotes: 1, quotesExact: 1 })
  })
})
