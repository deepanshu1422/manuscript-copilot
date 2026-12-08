/**
 * Retrieval-augmented context for the continuity checker: for chapter N, query
 * the index of chapters 1..N-1 with every chunk of chapter N and keep the best
 * distinct passages (score-ordered, capped by count).
 */
import type { Book } from './types'
import { chunkChapter, type Chunk } from './chunker'
import type { Retriever } from './retrieval'

export interface RetrievedContext {
  chapter: string
  passages: { id: string; chapter: string; score: number; start: number; end: number; text: string }[]
}

export async function buildContinuityContext(
  book: Book,
  chapterId: string,
  retriever: Retriever,
  opts: { perQuery?: number; maxPassages?: number } = {},
): Promise<RetrievedContext> {
  const perQuery = opts.perQuery ?? 4
  const maxPassages = opts.maxPassages ?? 24
  const idx = book.chapters.findIndex((c) => c.id === chapterId)
  const prior = new Set(book.chapters.slice(0, idx).map((c) => c.id))
  const queries = chunkChapter(book.chapters[idx], { targetWords: 120 })
  const best = new Map<string, { chunk: Chunk; score: number }>()
  for (const q of queries) {
    for (const h of await retriever.search(q.text, perQuery, (c) => prior.has(c.chapter))) {
      const cur = best.get(h.chunk.id)
      if (!cur || h.score > cur.score) best.set(h.chunk.id, h)
    }
  }
  const passages = [...best.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPassages)
    .sort((a, b) => (a.chunk.chapter === b.chunk.chapter ? a.chunk.start - b.chunk.start : chapterNum(a.chunk.chapter) - chapterNum(b.chunk.chapter)))
    .map(({ chunk, score }) => ({ id: chunk.id, chapter: chunk.chapter, score: +score.toFixed(4), start: chunk.start, end: chunk.end, text: chunk.text }))
  return { chapter: chapterId, passages }
}

const chapterNum = (id: string) => Number(id.replace(/\D/g, ''))
