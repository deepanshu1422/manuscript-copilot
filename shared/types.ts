// Shared domain types used by the pipeline, server, evals and UI.

export interface Chapter {
  id: string // "ch1"
  number: number
  title: string
  paragraphs: string[]
}

export interface Book {
  title: string
  author: string
  source: string
  chapters: Chapter[]
}

/** A verbatim quote the model claims supports a statement. */
export interface Evidence {
  chapter: string
  quote: string
}

export type EvidenceStatus = 'verified' | 'verified_fuzzy' | 'relocated' | 'rejected'

/** Evidence after the verifier has located it (or failed to) in the manuscript. */
export interface VerifiedEvidence extends Evidence {
  status: EvidenceStatus
  /** chapter where the quote was actually found (may differ from the cited one: "relocated") */
  foundIn?: string
  start?: number
  end?: number
  score: number
}

export type ClaimStatus = 'verified' | 'rejected' | 'warning'

export interface Verification {
  status: ClaimStatus
  reasons: string[]
  evidence: VerifiedEvidence[]
  /** optional layer-3 verdict from an LLM judge: do the (verified) quotes actually support the claim? */
  judge?: { verdict: 'supported' | 'partial' | 'unsupported'; reason: string }
}

export interface CharacterEntry {
  name: string
  aliases: string[]
  traits: { text: string; evidence: Evidence[] }[]
  relationships: { to: string; kind: string; evidence: Evidence[] }[]
  firstAppearance: Evidence
}

export interface PlaceEntry {
  name: string
  description: string
  evidence: Evidence[]
}

export interface EventEntry {
  chapter: string
  order: number
  summary: string
  when: string
  evidence: Evidence[]
}

export interface Beat {
  title: string
  who: string[]
  where: string
  what: string
  mood: string
  evidence: Evidence[]
}

export interface ContinuityFlag {
  type: 'name' | 'age' | 'appearance' | 'timeline' | 'relationship' | 'place' | 'wealth' | 'other'
  severity: 'high' | 'medium' | 'low'
  summary: string
  /** the passage in the checked chapter */
  evidence: Evidence
  /** the earlier passage it conflicts with */
  conflictsWith: Evidence
  suggestion: string
}

/** Anything the model asserted, wrapped with the verifier's verdict. */
export interface Checked<T> {
  claim: T
  verification: Verification
}
