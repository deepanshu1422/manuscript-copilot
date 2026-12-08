/**
 * Data access. Two modes:
 *  - static (default, deployed): AI outputs come from pre-generated, verified fixtures bundled at build time.
 *  - live: set VITE_API_BASE (e.g. "/api" with `npm run server`) and the panel fetches from the Node API.
 */
import originalBook from '../data/chapters.json'
import seededBook from '../data/chapters-seeded.json'
import bibleFx from '../fixtures/bible.json'
import storyboardFx from '../fixtures/storyboard.json'
import continuityFx from '../fixtures/continuity.json'
import guardFx from '../fixtures/guard.json'
import metaFx from '../fixtures/meta.json'
import evalResults from '../evals/results.json'
import goldenErrors from '../evals/golden/seeded-errors.json'
import type { Book, Verification } from '../shared/types'

export type Variant = 'original' | 'seeded'
export const books: Record<Variant, Book> = { original: originalBook as Book, seeded: seededBook as Book }

export interface TraitOut { text: string; chapter: string; verification: Verification }
export interface RelOut { to: string; kind: string; chapter: string; verification: Verification }
export interface CharacterOut {
  id: string
  name: string
  aliases: string[]
  epithets?: string[]
  chapters: string[]
  firstAppearance: Verification | null
  traits: TraitOut[]
  relationships: RelOut[]
}
export interface PlaceOut { name: string; chapters: string[]; mentions: { description: string; chapter: string; verification: Verification }[] }
export interface EventOut { chapter: string; order: number; summary: string; when: string; verification: Verification }
export interface Bible { characters: CharacterOut[]; places: PlaceOut[]; timeline: EventOut[] }
export interface BeatOut { title: string; who: string[]; where: string; what: string; mood: string; verification: Verification }
export interface FlagOut {
  chapter: string
  type: string
  severity: 'high' | 'medium' | 'low'
  summary: string
  suggestion: string
  evidence: { chapter: string; quote: string }
  conflictsWith: { chapter: string; quote: string }
  verification: Verification
}
export interface ContinuityOut { flags: FlagOut[]; retrieval: Record<string, { id: string; chapter: string; score: number }[]> }
export interface GuardStatsOut { claims: number; verified: number; warnings: number; rejected: number; quotes: number; quotesExact: number; quotesFuzzy: number; quotesRelocated: number; quotesRejected: number }
export interface GuardOut {
  overall: GuardStatsOut
  bible: GuardStatsOut
  storyboard: GuardStatsOut
  continuity: GuardStatsOut
  judge: { judged: number; supported: number; partial: number; unsupported: number }
  probe: { stats: GuardStatsOut; claims: { subject: string; claim: string; verification: Verification }[] }
  flagged: { kind: string; source: string; label: string; verification: Verification }[]
}

export const fixtures = {
  bible: bibleFx as unknown as Bible,
  storyboard: storyboardFx as unknown as Record<string, BeatOut[]>,
  continuity: continuityFx as unknown as Record<Variant, ContinuityOut>,
  guard: guardFx as unknown as GuardOut,
  meta: metaFx as Record<string, unknown>,
  evals: evalResults as unknown as EvalResults,
  golden: goldenErrors as { errors: { id: string; type: string; chapter: string; description: string }[] },
}

export interface EvalResults {
  generatedAt: string
  llm: { llmCalls: number; models: string[]; totalCostUsd: number; retriever: string; medianLatencyMs: number; provider: string }
  continuity: {
    goldErrors: number
    raw: { recall: number; precision: number; f1: number; flags: number }
    guarded: { recall: number; precision: number; f1: number; flags: number; truePositiveFlags: number; detected: string[]; missed: string[] }
    retrievalRecall: number
    retrievalHits: string
    retrievalMissed: string[]
    originalManuscriptFalseAlarms: number
    perError: { id: string; type: string; chapter: string; detected: boolean }[]
  }
  citations: { quotes: number; quotesFound: number; rate: number; exactRate: number; claims: number; claimsVerified: number; claimsWarning: number; claimsRejected: number }
  guardStressTest: { sourceQuotes: number; corruptionCatchRate: number; benignAcceptRate: number; byTransform: { transform: string; expected: string; n: number; correct: number; rate: number }[] }
  judge: { judged: number; supported: number; partial: number; unsupported: number }
  characters: { gold: number; predicted: number; precision: number; recall: number; f1: number; missed: string[]; unmatchedPredictions: string[]; firstAppearanceAccuracy: number; keyFactRecall: number; keyFactsFound: string; keyFactsMissed: string[] }
}

const API = import.meta.env.VITE_API_BASE as string | undefined
export const liveMode = Boolean(API)

/** In live mode, replace bundled fixtures with whatever the API serves. */
export async function hydrateFromApi(): Promise<void> {
  if (!API) return
  const get = async (p: string) => (await fetch(`${API}${p}`)).json()
  const [bible, continuity, guard, storyboard] = await Promise.all([get('/bible'), get('/continuity'), get('/guard'), get('/storyboard')])
  Object.assign(fixtures, { bible, continuity, guard, storyboard })
}
