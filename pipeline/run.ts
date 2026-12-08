/**
 * Stage 1 of the pipeline: real model calls -> fixtures/raw/*.json
 * Each raw file records the exact prompt hash, model, cost, latency and the
 * structured output, so every fixture is traceable to a real call.
 *
 *   npm run pipeline                       # all steps, skips calls already cached in fixtures/raw
 *   npm run pipeline -- --only continuity  # one step
 *   npm run pipeline -- --force            # re-run calls
 * Then: npx tsx pipeline/build-fixtures.ts (verifier + merge -> fixtures/*.json)
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Book } from '../shared/types'
import { chunkChapter } from '../shared/chunker'
import { buildContinuityContext } from '../shared/context'
import { getProvider, pool } from './llm'
import { makeRetriever } from './embeddings'
import { SYSTEM, biblePrompt, clustersPrompt, continuityPrompt, storyboardPrompt } from './prompts'
import { bibleChapterSchema, clustersSchema, continuitySchema, storyboardSchema } from './schemas'

const root = new URL('..', import.meta.url)
const RAW = new URL('fixtures/raw/', root)
mkdirSync(RAW, { recursive: true })
const load = (p: string): Book => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const original = load('data/chapters.json')
const seeded = load('data/chapters-seeded.json')

const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : ['bible', 'storyboard', 'clusters', 'continuity']
const force = args.includes('--force')
const concurrency = Number(process.env.CONCURRENCY ?? 4)
const provider = getProvider()
let calls = 0

async function call(file: string, prompt: string, schema: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const path = new URL(file, RAW)
  if (existsSync(path) && !force) return JSON.parse(readFileSync(path, 'utf8'))
  const t = Date.now()
  process.stdout.write(`-> ${file} ... `)
  const res = await provider.generate({ system: SYSTEM, prompt, schema })
  calls++
  const rec = { file, promptSha256: createHash('sha256').update(SYSTEM + prompt).digest('hex'), meta: res.meta, ...extra, output: res.data }
  writeFileSync(path, JSON.stringify(rec, null, 2))
  console.log(`done ${((Date.now() - t) / 1000).toFixed(0)}s $${res.meta.costUsd?.toFixed(3) ?? '?'}`)
  return rec
}

async function main() {
  const jobs: (() => Promise<unknown>)[] = []
  if (only.includes('bible')) for (const ch of original.chapters) jobs.push(() => call(`bible-${ch.id}.json`, biblePrompt(ch), bibleChapterSchema))
  if (only.includes('storyboard')) for (const ch of original.chapters) jobs.push(() => call(`storyboard-${ch.id}.json`, storyboardPrompt(ch), storyboardSchema))
  if (only.includes('continuity')) {
    for (const [variant, book] of [['original', original], ['seeded', seeded]] as const) {
      const retriever = makeRetriever()
      await retriever.index(book.chapters.flatMap((c) => chunkChapter(c)))
      for (const ch of book.chapters.slice(1)) {
        const ctx = await buildContinuityContext(book, ch.id, retriever)
        jobs.push(() =>
          call(`continuity-${variant}-${ch.id}.json`, continuityPrompt(ch, ctx.passages), continuitySchema, {
            retriever: retriever.name,
            retrieved: ctx.passages.map(({ id, chapter, score, start, end }) => ({ id, chapter, score, start, end })),
          }),
        )
      }
    }
  }
  await pool(jobs, concurrency, (j) => j())

  if (only.includes('clusters')) {
    const names = original.chapters.flatMap((ch) => {
      const p = new URL(`bible-${ch.id}.json`, RAW)
      if (!existsSync(p)) return []
      const rec = JSON.parse(readFileSync(p, 'utf8'))
      return rec.output.characters.map((c: { name: string; aliases: string[] }) => ({ chapter: ch.id, name: c.name, aliases: c.aliases }))
    })
    if (names.length) await call('clusters.json', clustersPrompt(names), clustersSchema)
  }
  console.log(`new model calls this run: ${calls} (provider ${provider.name})`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
