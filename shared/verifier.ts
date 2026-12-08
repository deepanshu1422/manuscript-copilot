/**
 * Hallucination guard.
 *
 * Every model claim must carry at least one evidence quote. The verifier
 * locates each quote in the manuscript (exact token match, then fuzzy) and
 * decides whether the claim survives:
 *
 *   verified        all quotes found verbatim (modulo punctuation/case) in the cited chapter
 *   verified_fuzzy  found with similarity >= threshold (minor model transcription drift)
 *   relocated       found, but in a different chapter than cited (claim kept, citation corrected)
 *   rejected        not found anywhere -> the claim is dropped from the UI
 *
 * Optional entity grounding: if a claim is about a named entity, at least one
 * quote (or the text immediately around it) should mention that entity or an
 * alias. Failing that, the claim is kept but downgraded to "warning".
 */
import type { Evidence, Verification, VerifiedEvidence } from './types'
import { findQuote, tokenize, type FindOptions } from './spans'

export interface VerifyOptions extends FindOptions {
  /** names that should appear near the evidence (entity grounding) */
  entityNames?: string[]
  /** characters of context on each side used for entity grounding (default 400) */
  groundingWindow?: number
}

export function verifyEvidence(ev: Evidence, texts: Map<string, string>, opts: VerifyOptions = {}): VerifiedEvidence {
  const cited = texts.get(ev.chapter)
  if (cited !== undefined) {
    const m = findQuote(cited, ev.quote, opts)
    if (m) return { ...ev, status: m.method === 'exact' ? 'verified' : 'verified_fuzzy', foundIn: ev.chapter, start: m.start, end: m.end, score: m.score }
  }
  for (const [id, text] of texts) {
    if (id === ev.chapter) continue
    const m = findQuote(text, ev.quote, opts)
    if (m) return { ...ev, status: 'relocated', foundIn: id, start: m.start, end: m.end, score: m.score }
  }
  return { ...ev, status: 'rejected', score: 0 }
}

function mentionsEntity(text: string, names: string[]): boolean {
  const toks = new Set(tokenize(text).map((t) => t.t))
  return names.some((n) => {
    // only proper-noun words count ("Mr. Bennet" -> bennet; "his lady" -> nothing)
    const nt = (n.match(/\p{Lu}[\p{L}’']*/gu) ?? [])
      .map((w) => w.toLowerCase().replace(/[’'].*$/, ''))
      .filter((t) => !['mr', 'mrs', 'miss', 'sir', 'lady', 'the', 'of', 'my', 'colonel'].includes(t))
    return nt.length > 0 && nt.some((t) => toks.has(t))
  })
}

export function verifyClaim(evidence: Evidence[], texts: Map<string, string>, opts: VerifyOptions = {}): Verification {
  if (!evidence || evidence.length === 0) return { status: 'rejected', reasons: ['no evidence quoted'], evidence: [] }
  const checked = evidence.map((e) => verifyEvidence(e, texts, opts))
  const reasons: string[] = []
  const rejected = checked.filter((e) => e.status === 'rejected')
  if (rejected.length) {
    reasons.push(`${rejected.length}/${checked.length} quote(s) not found in manuscript`)
    return { status: 'rejected', reasons, evidence: checked }
  }
  let status: Verification['status'] = 'verified'
  if (checked.some((e) => e.status === 'relocated')) reasons.push('citation pointed at the wrong chapter (corrected)')
  if (checked.some((e) => e.status === 'verified_fuzzy')) reasons.push('quote matched approximately')

  if (opts.entityNames?.length) {
    const w = opts.groundingWindow ?? 400
    const grounded = checked.some((e) => {
      const t = texts.get(e.foundIn!)!
      return mentionsEntity(t.slice(Math.max(0, e.start! - w), e.end! + w), opts.entityNames!)
    })
    if (!grounded) {
      status = 'warning'
      reasons.push('evidence never mentions the entity it is about')
    }
  }
  return { status, reasons, evidence: checked }
}

export interface GuardStats {
  claims: number
  verified: number
  warnings: number
  rejected: number
  quotes: number
  quotesExact: number
  quotesFuzzy: number
  quotesRelocated: number
  quotesRejected: number
}

export function summarize(verifications: Verification[]): GuardStats {
  const s: GuardStats = { claims: 0, verified: 0, warnings: 0, rejected: 0, quotes: 0, quotesExact: 0, quotesFuzzy: 0, quotesRelocated: 0, quotesRejected: 0 }
  for (const v of verifications) {
    s.claims++
    if (v.status === 'verified') s.verified++
    else if (v.status === 'warning') s.warnings++
    else s.rejected++
    for (const e of v.evidence) {
      s.quotes++
      if (e.status === 'verified') s.quotesExact++
      else if (e.status === 'verified_fuzzy') s.quotesFuzzy++
      else if (e.status === 'relocated') s.quotesRelocated++
      else s.quotesRejected++
    }
  }
  return s
}
