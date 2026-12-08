/**
 * Span matching: find a (possibly slightly mangled) quote inside a text and
 * return character offsets into the ORIGINAL text.
 *
 * Both sides are reduced to lowercase alphanumeric tokens, so differences in
 * curly vs straight quotes, dashes, punctuation, line wrapping and casing never
 * matter. If the exact token sequence is absent, a sliding-window token-level
 * Levenshtein similarity is used (threshold configurable).
 */

export interface Token {
  t: string
  start: number
  end: number
}

const TOKEN_RE = /[\p{L}\p{N}]+/gu

export function tokenize(text: string): Token[] {
  const out: Token[] = []
  for (const m of text.matchAll(TOKEN_RE)) {
    const start = m.index ?? 0
    out.push({ t: m[0].toLowerCase(), start, end: start + m[0].length })
  }
  return out
}

/** Readable normalisation (used for display/dedup, not matching). */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[–—]|--/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface SpanMatch {
  start: number
  end: number
  /** 1 = exact token match, otherwise similarity in [0,1) */
  score: number
  method: 'exact' | 'fuzzy'
}

function exactTokenSearch(hay: Token[], needle: string[]): number {
  const n = needle.length
  outer: for (let i = 0; i + n <= hay.length; i++) {
    for (let j = 0; j < n; j++) if (hay[i + j].t !== needle[j]) continue outer
    return i
  }
  return -1
}

/** Levenshtein distance between two token arrays. */
export function tokenLevenshtein(a: string[], b: string[]): number {
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = new Array<number>(n + 1)
  let cur = new Array<number>(n + 1)
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    cur[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    ;[prev, cur] = [cur, prev]
  }
  return prev[n]
}

export interface FindOptions {
  /** minimum similarity to accept a fuzzy match (default 0.85) */
  threshold?: number
  /** quotes shorter than this many tokens must match exactly (default 4) */
  minFuzzyTokens?: number
}

export function findQuote(text: string, quote: string, opts: FindOptions = {}): SpanMatch | null {
  const threshold = opts.threshold ?? 0.85
  const minFuzzy = opts.minFuzzyTokens ?? 4
  const q = tokenize(quote).map((x) => x.t)
  if (q.length === 0) return null
  const hay = tokenize(text)

  const at = exactTokenSearch(hay, q)
  if (at >= 0) return { start: hay[at].start, end: hay[at + q.length - 1].end, score: 1, method: 'exact' }
  if (q.length < minFuzzy) return null

  // Sliding window of a few lengths around the quote length; cheap pre-filter on shared vocabulary.
  const qSet = new Set(q)
  let best: SpanMatch | null = null
  const slack = Math.max(1, Math.round(q.length * 0.15))
  for (let len = q.length - slack; len <= q.length + slack; len++) {
    if (len <= 0) continue
    for (let i = 0; i + len <= hay.length; i++) {
      let shared = 0
      for (let k = i; k < i + len; k++) if (qSet.has(hay[k].t)) shared++
      if (shared / Math.max(len, q.length) < threshold - 0.1) continue
      const win = hay.slice(i, i + len).map((x) => x.t)
      const sim = 1 - tokenLevenshtein(win, q) / Math.max(win.length, q.length)
      if (sim >= threshold && (!best || sim > best.score)) {
        best = { start: hay[i].start, end: hay[i + len - 1].end, score: sim, method: 'fuzzy' }
      }
    }
  }
  return best
}

/** True if [aStart,aEnd) and [bStart,bEnd) overlap. */
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}
