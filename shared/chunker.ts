/**
 * Paragraph-aware chunker. Packs whole paragraphs into chunks of ~targetWords,
 * splitting only paragraphs that are themselves longer than maxWords (on
 * sentence boundaries). Each chunk keeps character offsets into chapterText().
 */
import type { Chapter } from './types'
import { chapterText, wordCount } from './book'

export interface Chunk {
  id: string
  chapter: string
  start: number
  end: number
  text: string
  words: number
}

export interface ChunkOptions {
  targetWords?: number
  maxWords?: number
  /** number of trailing paragraphs/sentences repeated at the start of the next chunk */
  overlapUnits?: number
}

interface Unit {
  start: number
  end: number
  words: number
}

function units(ch: Chapter, maxWords: number): Unit[] {
  const out: Unit[] = []
  let offset = 0
  for (const p of ch.paragraphs) {
    const w = wordCount(p)
    if (w <= maxWords) {
      out.push({ start: offset, end: offset + p.length, words: w })
    } else {
      // split long paragraph on sentence ends
      const re = /[^.!?]+[.!?]+[”’"']*\s*|[^.!?]+$/g
      for (const m of p.matchAll(re)) {
        const s = offset + (m.index ?? 0)
        const text = m[0].trimEnd()
        if (text.trim()) out.push({ start: s, end: s + text.length, words: wordCount(text) })
      }
    }
    offset += p.length + 2 // "\n\n"
  }
  return out
}

export function chunkChapter(ch: Chapter, opts: ChunkOptions = {}): Chunk[] {
  const target = opts.targetWords ?? 220
  const maxWords = opts.maxWords ?? 320
  const overlap = opts.overlapUnits ?? 0
  const text = chapterText(ch)
  const us = units(ch, maxWords)
  const chunks: Chunk[] = []
  let i = 0
  while (i < us.length) {
    let j = i
    let words = 0
    while (j < us.length && (words === 0 || words + us[j].words <= target)) {
      words += us[j].words
      j++
    }
    const start = us[i].start
    const end = us[j - 1].end
    chunks.push({ id: `${ch.id}-k${chunks.length}`, chapter: ch.id, start, end, text: text.slice(start, end), words })
    if (j >= us.length) break
    i = Math.max(i + 1, j - overlap)
  }
  return chunks
}
