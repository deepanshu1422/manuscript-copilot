/**
 * Eval harness. Scores the committed fixtures against hand-labelled golden data.
 *
 *   npm run eval   -> prints a table, writes evals/results.json
 *
 * Metrics
 *  - continuity recall / precision on the seeded manuscript (10 injected errors), before and after the guard
 *  - false alarms on the untouched original (proxy for precision on real prose)
 *  - retrieval recall: was the contradicted passage in the retrieved context?
 *  - citation verification rate: share of model quotes found in the manuscript
 *  - character extraction P/R/F1 + first-appearance accuracy + key-fact recall vs. hand labels
 */
import { readFileSync, writeFileSync } from 'node:fs'
import type { Book, Verification } from '../shared/types'
import { bookTextMap } from '../shared/book'
import { findQuote, overlaps } from '../shared/spans'
import { verifyEvidence } from '../shared/verifier'
import { runPerturbation } from './perturb'

const root = new URL('..', import.meta.url)
const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(p, root), 'utf8'))

const seeded = load<Book>('data/chapters-seeded.json')
const original = load<Book>('data/chapters.json')
const textsS = bookTextMap(seeded)
const textsO = bookTextMap(original)
const goldErrors = load<{ errors: { id: string; type: string; chapter: string; replace: string; find: string; contradicts: { chapter: string; quote: string } }[] }>('evals/golden/seeded-errors.json').errors
const goldChars = load<{ characters: { name: string; aliases: string[]; firstChapter: string }[]; facts: { character: string; fact: string; chapter: string; quote: string }[] }>('evals/golden/characters.json')

interface Flag {
  chapter: string
  summary: string
  type: string
  evidence: { chapter: string; quote: string }
  conflictsWith: { chapter: string; quote: string }
  verification: Verification
}
const cont = load<{ original: { flags: Flag[]; retrieval: Record<string, { id: string; chapter: string; start: number; end: number }[]> }; seeded: { flags: Flag[]; retrieval: Record<string, { id: string; chapter: string; start: number; end: number }[]> } }>('fixtures/continuity.json')
const guard = load<{ overall: Record<string, number>; bible: Record<string, number>; storyboard: Record<string, number>; continuity: Record<string, number>; judge: Record<string, number>; probe: { stats: Record<string, number> } }>('fixtures/guard.json')
const allQuotes = collectQuotes() // every verbatim-verified quote in bible + storyboard (function hoisted below)
const meta = load<Record<string, unknown>>('fixtures/meta.json')
const bible = load<{
  characters: { name: string; aliases: string[]; firstAppearance: Verification | null; traits: { verification: Verification }[]; relationships: { verification: Verification }[] }[]
}>('fixtures/bible.json')

// ---------------- Continuity ----------------
// location of each injected sentence in the seeded text
const goldSpans = goldErrors.map((e) => {
  const m = findQuote(textsS.get(e.chapter)!, e.replace)!
  return { ...e, start: m.start, end: m.end }
})

/** Locate a flag's quotes in the seeded text (independently of the guard, so raw flags can be scored too). */
function flagSpans(f: Flag) {
  return [f.evidence, f.conflictsWith].map((ev) => verifyEvidence(ev, textsS)).filter((v) => v.status !== 'rejected')
}
function matchFlag(f: Flag): string | null {
  for (const g of goldSpans) for (const s of flagSpans(f)) if (s.foundIn === g.chapter && overlaps(s.start!, s.end!, g.start, g.end)) return g.id
  return null
}
function scoreFlags(flags: Flag[]) {
  const matched = flags.map(matchFlag)
  const detected = new Set(matched.filter(Boolean) as string[])
  const tp = matched.filter(Boolean).length
  return {
    flags: flags.length,
    truePositiveFlags: tp,
    falsePositiveFlags: flags.length - tp,
    detected: [...detected].sort(),
    missed: goldErrors.map((e) => e.id).filter((id) => !detected.has(id)),
    recall: detected.size / goldErrors.length,
    precision: flags.length ? tp / flags.length : 0,
  }
}
const kept = (fs: Flag[]) => fs.filter((f) => f.verification.status !== 'rejected')
const seededRaw = scoreFlags(cont.seeded.flags)
const seededGuarded = scoreFlags(kept(cont.seeded.flags))
const f1 = (p: number, r: number) => (p + r ? (2 * p * r) / (p + r) : 0)

// retrieval recall: for cross-chapter errors, did the retrieved context contain the contradicted quote?
const crossChapter = goldErrors.filter((e) => e.contradicts.chapter !== e.chapter)
const retrievalHits = crossChapter.filter((e) => {
  const m = findQuote(textsS.get(e.contradicts.chapter)!, e.contradicts.quote)!
  return (cont.seeded.retrieval[e.chapter] ?? []).some((p) => p.chapter === e.contradicts.chapter && overlaps(p.start, p.end, m.start, m.end))
})

const originalFalseAlarms = kept(cont.original.flags)

// ---------------- Citations ----------------
const g = guard.overall
const citation = {
  quotes: g.quotes,
  quotesFound: g.quotesExact + g.quotesFuzzy + g.quotesRelocated,
  rate: (g.quotesExact + g.quotesFuzzy + g.quotesRelocated) / g.quotes,
  exactRate: g.quotesExact / g.quotes,
  claims: g.claims,
  claimsVerified: g.verified,
  claimsWarning: g.warnings,
  claimsRejected: g.rejected,
  claimVerifiedRate: g.verified / g.claims,
}

// ---------------- Guard stress test ----------------
function collectQuotes() {
  const seen = new Set<string>()
  const out: { chapter: string; quote: string }[] = []
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk)
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>
      if (typeof o.quote === 'string' && typeof o.foundIn === 'string' && o.status === 'verified' && !seen.has(o.quote)) {
        seen.add(o.quote)
        out.push({ chapter: o.foundIn, quote: o.quote })
      }
      Object.values(o).forEach(walk)
    }
  }
  walk(load('fixtures/bible.json'))
  walk(load('fixtures/storyboard.json'))
  return out
}
const perturbation = runPerturbation(allQuotes, textsO)
const benign = perturbation.filter((p) => p.expected !== 'reject')
const corrupt = perturbation.filter((p) => p.expected === 'reject')
const sumRate = (ps: typeof perturbation) => ps.reduce((a, p) => a + p.correct, 0) / ps.reduce((a, p) => a + p.n, 0)

// ---------------- Characters ----------------
const n = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim()
const goldIndex = goldChars.characters.map((c) => ({ ...c, keys: new Set([c.name, ...c.aliases].map(n)) }))
const predMatches = bible.characters.map((p) => {
  const pk = [p.name, ...p.aliases].map(n)
  // prefer a match on the canonical name, then on aliases
  return goldIndex.find((gc) => gc.keys.has(n(p.name))) ?? goldIndex.find((gc) => pk.some((k) => gc.keys.has(k))) ?? null
})
const matchedGold = new Set(predMatches.filter(Boolean).map((gc) => gc!.name))
const charP = predMatches.filter(Boolean).length / bible.characters.length
const charR = matchedGold.size / goldIndex.length
let firstOk = 0
let firstTotal = 0
bible.characters.forEach((p, i) => {
  const gc = predMatches[i]
  if (!gc || !p.firstAppearance) return
  firstTotal++
  if (p.firstAppearance.evidence[0]?.foundIn === gc.firstChapter) firstOk++
})
const factHits = goldChars.facts.filter((fact) => {
  const m = findQuote(textsO.get(fact.chapter)!, fact.quote)!
  return bible.characters.some((p, i) => {
    if (predMatches[i]?.name !== fact.character) return false
    return [...p.traits, ...p.relationships].some(
      (t) => t.verification.status !== 'rejected' && t.verification.evidence.some((e) => e.foundIn === fact.chapter && overlaps(e.start!, e.end!, m.start, m.end)),
    )
  })
})

const results = {
  generatedAt: new Date().toISOString(),
  llm: meta,
  continuity: {
    goldErrors: goldErrors.length,
    raw: { ...seededRaw, f1: f1(seededRaw.precision, seededRaw.recall) },
    guarded: { ...seededGuarded, f1: f1(seededGuarded.precision, seededGuarded.recall) },
    retrievalRecall: retrievalHits.length / crossChapter.length,
    retrievalHits: `${retrievalHits.length}/${crossChapter.length}`,
    retrievalMissed: crossChapter.filter((e) => !retrievalHits.includes(e)).map((e) => e.id),
    originalManuscriptFalseAlarms: originalFalseAlarms.length,
    originalFlags: originalFalseAlarms.map((f) => ({ chapter: f.chapter, summary: f.summary })),
    perError: goldErrors.map((e) => ({ id: e.id, type: e.type, chapter: e.chapter, detected: seededGuarded.detected.includes(e.id) })),
  },
  citations: citation,
  guardStressTest: { sourceQuotes: allQuotes.length, corruptionCatchRate: sumRate(corrupt), benignAcceptRate: sumRate(benign), byTransform: perturbation },
  judge: guard.judge,
  naiveProbe: guard.probe.stats,
  guardBySource: { bible: guard.bible, storyboard: guard.storyboard, continuity: guard.continuity },
  characters: {
    gold: goldIndex.length,
    predicted: bible.characters.length,
    precision: charP,
    recall: charR,
    f1: f1(charP, charR),
    missed: goldIndex.filter((gc) => !matchedGold.has(gc.name)).map((gc) => gc.name),
    unmatchedPredictions: bible.characters.filter((_, i) => !predMatches[i]).map((p) => p.name),
    firstAppearanceAccuracy: firstTotal ? firstOk / firstTotal : 0,
    keyFactRecall: factHits.length / goldChars.facts.length,
    keyFactsFound: `${factHits.length}/${goldChars.facts.length}`,
    keyFactsMissed: goldChars.facts.filter((f) => !factHits.includes(f)).map((f) => `${f.character}: ${f.fact}`),
  },
}

writeFileSync(new URL('evals/results.json', root), JSON.stringify(results, null, 2))

const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const rows: [string, string][] = [
  ['Continuity recall (seeded, after guard)', `${pct(seededGuarded.recall)}  (${seededGuarded.detected.length}/${goldErrors.length})`],
  ['Continuity precision (seeded, after guard)', `${pct(seededGuarded.precision)}  (${seededGuarded.truePositiveFlags}/${seededGuarded.flags} flags)`],
  ['Continuity F1 (after guard)', pct(results.continuity.guarded.f1)],
  ['Continuity recall / precision (raw model)', `${pct(seededRaw.recall)} / ${pct(seededRaw.precision)}`],
  ['False alarms on original manuscript', String(originalFalseAlarms.length)],
  ['Retrieval recall (contradicted passage in context)', `${pct(results.continuity.retrievalRecall)}  (${results.continuity.retrievalHits})`],
  ['Citation verification rate (quotes found)', `${pct(citation.rate)}  (${citation.quotesFound}/${citation.quotes}; exact ${pct(citation.exactRate)})`],
  ['Claims verified / warned / rejected', `${citation.claimsVerified} / ${citation.claimsWarning} / ${citation.claimsRejected} of ${citation.claims}`],
  ['Guard: corrupted quotes caught (synthetic)', `${pct(sumRate(corrupt))}  (${corrupt.reduce((a, p) => a + p.n, 0)} cases)`],
  ['Guard: benign variants accepted (synthetic)', `${pct(sumRate(benign))}  (${benign.reduce((a, p) => a + p.n, 0)} cases)`],
  ['LLM judge on sampled claims (sup/partial/unsup)', `${guard.judge.supported} / ${guard.judge.partial} / ${guard.judge.unsupported}`],
  ['Character extraction P / R / F1', `${pct(charP)} / ${pct(charR)} / ${pct(results.characters.f1)}`],
  ['First-appearance chapter accuracy', pct(results.characters.firstAppearanceAccuracy)],
  ['Key-fact recall (hand-labelled facts)', `${pct(results.characters.keyFactRecall)}  (${results.characters.keyFactsFound})`],
  ['LLM calls used for fixtures', String(meta.llmCalls)],
]
const w = Math.max(...rows.map((r) => r[0].length))
console.log('\nManuscript Copilot - eval results\n' + '-'.repeat(w + 40))
for (const [k, v] of rows) console.log(k.padEnd(w + 2) + v)
console.log('-'.repeat(w + 40))
if (seededGuarded.missed.length) console.log('missed errors:', seededGuarded.missed.join(', '))
if (results.characters.missed.length) console.log('missed characters:', results.characters.missed.join(', '))
console.log('wrote evals/results.json')
