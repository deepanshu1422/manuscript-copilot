/**
 * Retrieval over manuscript chunks.
 *
 * Default: TF-IDF sparse vectors with sublinear tf, L2-normalised, cosine
 * similarity. Zero dependencies, deterministic, runs in the browser and in CI.
 * A dense-embedding retriever (e.g. all-MiniLM-L6-v2 via transformers.js) can
 * be plugged in by implementing the Retriever interface; see
 * pipeline/embeddings.ts.
 */
import type { Chunk } from './chunker'

export interface Hit {
  chunk: Chunk
  score: number
}

export interface Retriever {
  readonly name: string
  index(chunks: Chunk[]): Promise<void>
  search(query: string, k: number, filter?: (c: Chunk) => boolean): Promise<Hit[]>
}

const STOP = new Set(
  'a an and are as at be but by for from had has have he her hers him his i if in into is it its me my no not of on or our she so such than that the their them then there these they this to was we were what when which who will with would you your said mr mrs miss very could should did do does been more one all any upon'.split(' '),
)

export function terms(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}]+/gu) ?? []).filter((t) => t.length > 2 && !STOP.has(t))
}

type SparseVec = Map<string, number>

export class TfidfRetriever implements Retriever {
  readonly name = 'tfidf-cosine'
  private chunks: Chunk[] = []
  private vecs: SparseVec[] = []
  private idf = new Map<string, number>()

  async index(chunks: Chunk[]): Promise<void> {
    this.chunks = chunks
    const df = new Map<string, number>()
    const tfs = chunks.map((c) => {
      const tf = new Map<string, number>()
      for (const t of terms(c.text)) tf.set(t, (tf.get(t) ?? 0) + 1)
      for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1)
      return tf
    })
    const N = chunks.length
    for (const [t, d] of df) this.idf.set(t, Math.log((N + 1) / (d + 1)) + 1)
    this.vecs = tfs.map((tf) => this.weigh(tf))
  }

  private weigh(tf: Map<string, number>): SparseVec {
    const v: SparseVec = new Map()
    let norm = 0
    for (const [t, f] of tf) {
      const w = (1 + Math.log(f)) * (this.idf.get(t) ?? 0)
      if (w > 0) {
        v.set(t, w)
        norm += w * w
      }
    }
    norm = Math.sqrt(norm) || 1
    for (const [t, w] of v) v.set(t, w / norm)
    return v
  }

  async search(query: string, k: number, filter?: (c: Chunk) => boolean): Promise<Hit[]> {
    const tf = new Map<string, number>()
    for (const t of terms(query)) tf.set(t, (tf.get(t) ?? 0) + 1)
    const q = this.weigh(tf)
    const hits: Hit[] = []
    this.chunks.forEach((chunk, i) => {
      if (filter && !filter(chunk)) return
      let s = 0
      const v = this.vecs[i]
      for (const [t, w] of q) s += w * (v.get(t) ?? 0)
      if (s > 0) hits.push({ chunk, score: s })
    })
    return hits.sort((a, b) => b.score - a.score).slice(0, k)
  }
}
