/**
 * Guard stress test without any model: take every real quote the model produced, corrupt it in
 * controlled ways, and check the verifier's verdict. Deterministic (seeded PRNG).
 *
 * benign transforms (should still verify): typography (curly->straight quotes, case, punctuation, whitespace),
 *   one-word transcription slip on long quotes, wrong-chapter citation (should be "relocated")
 * corruptions (should be rejected): paraphrase (30% of words replaced), splice of two unrelated quotes,
 *   fabricated quote (random manuscript words)
 */
import type { Evidence, EvidenceStatus } from '../shared/types'
import { tokenize } from '../shared/spans'
import { verifyEvidence } from '../shared/verifier'

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

export interface PerturbResult {
  transform: string
  expected: 'accept' | 'reject' | 'relocate'
  n: number
  correct: number
  rate: number
}

export function runPerturbation(quotes: Evidence[], texts: Map<string, string>, seed = 7): PerturbResult[] {
  const rand = rng(seed)
  const vocab = [...new Set([...texts.values()].flatMap((t) => tokenize(t).map((x) => x.t)))]
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
  const chapters = [...texts.keys()]
  const words = (q: string) => q.split(/\s+/)
  const cases: { transform: string; expected: PerturbResult['expected']; ev: Evidence }[] = []
  for (const q of quotes) {
    const w = words(q.quote)
    cases.push({ transform: 'typography', expected: 'accept', ev: { ...q, quote: q.quote.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[,;]/g, '').replace(/—|--/g, ' - ').toUpperCase() } })
    if (w.length >= 10) {
      const i = Math.floor(rand() * w.length)
      cases.push({ transform: 'one-word slip', expected: 'accept', ev: { ...q, quote: w.map((x, k) => (k === i ? pick(vocab) : x)).join(' ') } })
    }
    const other = chapters.filter((c) => c !== q.chapter)
    cases.push({ transform: 'wrong chapter cited', expected: 'relocate', ev: { chapter: pick(other), quote: q.quote } })
    if (w.length >= 6) {
      const n = Math.max(2, Math.round(w.length * 0.3))
      const idx = new Set<number>()
      while (idx.size < n) idx.add(Math.floor(rand() * w.length))
      cases.push({ transform: 'paraphrase (30% words)', expected: 'reject', ev: { ...q, quote: w.map((x, k) => (idx.has(k) ? pick(vocab) : x)).join(' ') } })
    }
    const o = pick(quotes)
    if (o.quote !== q.quote && w.length >= 6) {
      const ow = words(o.quote)
      cases.push({ transform: 'splice of two quotes', expected: 'reject', ev: { ...q, quote: [...w.slice(0, Math.ceil(w.length / 2)), ...ow.slice(Math.floor(ow.length / 2))].join(' ') } })
    }
    cases.push({ transform: 'fabricated', expected: 'reject', ev: { ...q, quote: Array.from({ length: Math.max(6, w.length) }, () => pick(vocab)).join(' ') } })
  }
  const ok = (exp: PerturbResult['expected'], s: EvidenceStatus) =>
    exp === 'accept' ? s === 'verified' || s === 'verified_fuzzy' : exp === 'relocate' ? s === 'relocated' : s === 'rejected'
  const groups = new Map<string, PerturbResult>()
  for (const c of cases) {
    const s = verifyEvidence(c.ev, texts).status
    const g = groups.get(c.transform) ?? { transform: c.transform, expected: c.expected, n: 0, correct: 0, rate: 0 }
    g.n++
    if (ok(c.expected, s)) g.correct++
    groups.set(c.transform, g)
  }
  return [...groups.values()].map((g) => ({ ...g, rate: g.correct / g.n }))
}
