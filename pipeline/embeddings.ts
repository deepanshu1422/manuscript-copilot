/**
 * Retriever factory.
 *
 *   RETRIEVER=tfidf  (default) sparse TF-IDF cosine, zero deps; used for the committed fixtures
 *   RETRIEVER=minilm           dense all-MiniLM-L6-v2 sentence embeddings via transformers.js
 *                              (npm i @huggingface/transformers; downloads ~23 MB model on first run)
 */
import type { Chunk } from '../shared/chunker'
import { TfidfRetriever, type Hit, type Retriever } from '../shared/retrieval'

class MiniLMRetriever implements Retriever {
  readonly name = 'minilm-l6-v2-cosine'
  private chunks: Chunk[] = []
  private vecs: Float32Array[] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private embedder: any

  private async embed(texts: string[]): Promise<Float32Array[]> {
    if (!this.embedder) {
      const mod = '@huggingface/transformers'
      const { pipeline } = await import(/* @vite-ignore */ mod)
      this.embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
    }
    const out = await this.embedder(texts, { pooling: 'mean', normalize: true })
    const dim = out.dims[1]
    return texts.map((_, i) => out.data.slice(i * dim, (i + 1) * dim) as Float32Array)
  }

  async index(chunks: Chunk[]): Promise<void> {
    this.chunks = chunks
    this.vecs = await this.embed(chunks.map((c) => c.text))
  }

  async search(query: string, k: number, filter?: (c: Chunk) => boolean): Promise<Hit[]> {
    const [q] = await this.embed([query])
    const hits: Hit[] = []
    this.chunks.forEach((chunk, i) => {
      if (filter && !filter(chunk)) return
      let s = 0
      const v = this.vecs[i]
      for (let d = 0; d < q.length; d++) s += q[d] * v[d]
      hits.push({ chunk, score: s })
    })
    return hits.sort((a, b) => b.score - a.score).slice(0, k)
  }
}

export function makeRetriever(): Retriever {
  return process.env.RETRIEVER === 'minilm' ? new MiniLMRetriever() : new TfidfRetriever()
}
