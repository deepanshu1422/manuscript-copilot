import { describe, expect, it } from 'vitest'
import { chunkChapter } from '../shared/chunker'
import { chapterText } from '../shared/book'
import { TfidfRetriever } from '../shared/retrieval'
import { buildContinuityContext } from '../shared/context'
import type { Book, Chapter } from '../shared/types'
import book from '../data/chapters.json'

const ch: Chapter = { id: 'chX', number: 1, title: 'X', paragraphs: ['One two three four five.', 'Six seven eight nine ten.', 'Eleven twelve thirteen fourteen fifteen.'] }

describe('chunker', () => {
  it('packs whole paragraphs and keeps offsets into chapterText', () => {
    const chunks = chunkChapter(ch, { targetWords: 10 })
    expect(chunks).toHaveLength(2)
    for (const c of chunks) expect(chapterText(ch).slice(c.start, c.end)).toBe(c.text)
    expect(chunks[0].words).toBe(10)
  })

  it('splits paragraphs longer than maxWords on sentence boundaries', () => {
    const long: Chapter = { ...ch, paragraphs: [Array.from({ length: 40 }, (_, i) => `Sentence number ${i} ends here.`).join(' ')] }
    const chunks = chunkChapter(long, { targetWords: 50, maxWords: 60 })
    expect(chunks.length).toBeGreaterThan(2)
    for (const c of chunks) expect(c.text.endsWith('.')).toBe(true)
  })

  it('covers every chapter of the real manuscript without gaps', () => {
    for (const c of (book as Book).chapters) {
      const chunks = chunkChapter(c)
      expect(chunks[0].start).toBe(0)
      expect(chunks.at(-1)!.end).toBe(chapterText(c).length)
    }
  })
})

describe('retrieval', () => {
  it('ranks the passage sharing rare terms first', async () => {
    const r = new TfidfRetriever()
    const all = (book as Book).chapters.flatMap((c) => chunkChapter(c))
    await r.index(all)
    const [top] = await r.search('estate entailed heirs male distant relation', 3)
    expect(top.chunk.chapter).toBe('ch7')
  })

  it('only retrieves context from earlier chapters', async () => {
    const r = new TfidfRetriever()
    await r.index((book as Book).chapters.flatMap((c) => chunkChapter(c)))
    const ctx = await buildContinuityContext(book as Book, 'ch4', r)
    expect(ctx.passages.length).toBeGreaterThan(0)
    expect(ctx.passages.every((p) => ['ch1', 'ch2', 'ch3'].includes(p.chapter))).toBe(true)
  })
})
