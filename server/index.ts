/**
 * Live-mode API (Fastify). The static demo does not need it; run it to serve the panel from a backend
 * and to run the verifier / continuity checker on arbitrary text.
 *
 *   npm run server                       # http://localhost:8790
 *   VITE_API_BASE=/api npm run dev       # UI reads from the API (vite proxies /api)
 *
 *   GET  /api/health
 *   GET  /api/bible | /api/storyboard | /api/guard      verified fixtures
 *   GET  /api/continuity                                 fixtures for both manuscript variants
 *   POST /api/verify      { chapters: {id: text}, claims: [{ evidence: [{chapter, quote}], entityNames? }] }
 *   POST /api/continuity  { chapters: [{id, title, paragraphs}], chapterId }   live RAG + LLM check (needs a provider)
 */
import Fastify from 'fastify'
import cors from '@fastify/cors'
import { readFileSync } from 'node:fs'
import type { Book, Chapter, ContinuityFlag, Evidence } from '../shared/types'
import { verifyClaim, summarize } from '../shared/verifier'
import { chunkChapter } from '../shared/chunker'
import { buildContinuityContext } from '../shared/context'
import { TfidfRetriever } from '../shared/retrieval'
import { bookTextMap } from '../shared/book'

const fx = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'))

export function buildServer() {
  const app = Fastify({ logger: false, bodyLimit: 5 * 1024 * 1024 })
  app.register(cors, { origin: true })

  app.get('/api/health', async () => ({ ok: true }))
  for (const name of ['bible', 'storyboard', 'guard', 'continuity']) app.get(`/api/${name}`, async () => fx(name))

  app.post<{ Body: { chapters: Record<string, string>; claims: { evidence: Evidence[]; entityNames?: string[] }[] } }>('/api/verify', async (req, reply) => {
    const { chapters, claims } = req.body ?? ({} as never)
    if (!chapters || !Array.isArray(claims)) return reply.code(400).send({ error: 'expected { chapters, claims }' })
    const texts = new Map(Object.entries(chapters))
    const results = claims.map((c) => verifyClaim(c.evidence, texts, { entityNames: c.entityNames }))
    return { results, summary: summarize(results) }
  })

  app.post<{ Body: { chapters: Chapter[]; chapterId: string } }>('/api/continuity', async (req, reply) => {
    const { chapters, chapterId } = req.body ?? ({} as never)
    if (!Array.isArray(chapters) || !chapters.some((c) => c.id === chapterId)) return reply.code(400).send({ error: 'expected { chapters, chapterId }' })
    const book: Book = { title: '', author: '', source: '', chapters }
    const retriever = new TfidfRetriever()
    await retriever.index(chapters.flatMap((c) => chunkChapter(c)))
    const ctx = await buildContinuityContext(book, chapterId, retriever)
    // LLM layer is loaded lazily so the read-only endpoints work without any provider configured
    const { getProvider } = await import('../pipeline/llm')
    const { SYSTEM, continuityPrompt } = await import('../pipeline/prompts')
    const { continuitySchema } = await import('../pipeline/schemas')
    const ch = chapters.find((c) => c.id === chapterId)!
    const res = await getProvider().generate<{ flags: ContinuityFlag[] }>({ system: SYSTEM, prompt: continuityPrompt(ch, ctx.passages), schema: continuitySchema })
    const texts = bookTextMap(book)
    const flags = res.data.flags.map((f) => ({ ...f, chapter: chapterId, verification: verifyClaim([f.evidence, f.conflictsWith], texts) }))
    return { flags: flags.filter((f) => f.verification.status !== 'rejected'), dropped: flags.filter((f) => f.verification.status === 'rejected').length, retrieved: ctx.passages.map(({ id, score }) => ({ id, score })), meta: res.meta }
  })
  return app
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 8790)
  buildServer()
    .listen({ port, host: '0.0.0.0' })
    .then(() => console.log(`Manuscript Copilot API on http://localhost:${port}`))
}
