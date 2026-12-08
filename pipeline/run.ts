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
import { NAIVE_SYSTEM, SYSTEM, biblePrompt, clustersPrompt, continuityPrompt, judgePrompt, probePrompt, storyboardPrompt } from './prompts'
import { bibleChapterSchema, clustersSchema, continuitySchema, judgeSchema, probeSchema, storyboardSchema } from './schemas'

const root = new URL('..', import.meta.url)
const RAW = new URL('fixtures/raw/', root)
mkdirSync(RAW, { recursive: true })
const load = (p: string): Book => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const original = load('data/chapters.json')
const seeded = load('data/chapters-seeded.json')

const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : ['bible', 'storyboard', 'clusters', 'continuity', 'probe']
const force = args.includes('--force')
const concurrency = Number(process.env.CONCURRENCY ?? 4)
const provider = getProvider()
let calls = 0

async function call(file: string, prompt: string, schema: Record<string, unknown>, extra: Record<string, unknown> = {}, system = SYSTEM) {
  const path = new URL(file, RAW)
  if (existsSync(path) && !force) return JSON.parse(readFileSync(path, 'utf8'))
  const t = Date.now()
  process.stdout.write(`-> ${file} ... `)
  const res = await provider.generate({ system, prompt, schema })
  calls++
  const rec = { file, promptSha256: createHash('sha256').update(system + prompt).digest('hex'), meta: res.meta, ...extra, output: res.data }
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
  if (only.includes('probe')) jobs.push(() => call('probe.json', probePrompt(original.chapters), probeSchema, { note: 'hallucination stress test with a naive system prompt' }, NAIVE_SYSTEM))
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
  if (only.includes('judge')) await judge()
  console.log(`new model calls this run: ${calls} (provider ${provider.name})`)
}

/**
 * Layer 3 of the guard: an LLM judge checks whether verbatim-verified quotes actually SUPPORT the claim.
 * Runs on (a) every claim the grounding heuristic warned about, (b) a deterministic sample of verified
 * bible claims, (c) every probe claim whose quotes exist. Needs fixtures from build-fixtures.ts first.
 */
async function judge() {
  type V = { status: string; evidence: { status: string; quote: string }[] }
  const guard = JSON.parse(readFileSync(new URL('fixtures/guard.json', root), 'utf8'))
  const bible = JSON.parse(readFileSync(new URL('fixtures/bible.json', root), 'utf8'))
  const items: { key: string; claim: string; quotes: string[] }[] = []
  const push = (key: string, claim: string, v: V) => {
    if (v.status === 'rejected' || items.some((i) => i.key === key)) return
    items.push({ key, claim, quotes: v.evidence.filter((e) => e.status !== 'rejected').map((e) => e.quote) })
  }
  for (const r of guard.flagged) if (r.kind !== 'probe') push(`${r.kind}|${r.source}|${r.label}`, r.label, r.verification)
  const verified: { key: string; claim: string; v: V }[] = []
  for (const c of bible.characters) {
    for (const t of c.traits) verified.push({ key: `trait|${t.chapter}|${c.name}: ${t.text}`, claim: `${c.name}: ${t.text}`, v: t.verification })
    for (const r of c.relationships) verified.push({ key: `relationship|${r.chapter}|${c.name} -> ${r.to}: ${r.kind}`, claim: `${c.name} is ${r.kind} of/to ${r.to}`, v: r.verification })
  }
  const pool_ = verified.filter((x) => x.v.status === 'verified')
  const step = Math.max(1, Math.floor(pool_.length / 40))
  for (let i = 0; i < pool_.length && items.length < 60; i += step) push(pool_[i].key, pool_[i].claim, pool_[i].v)
  for (const p of guard.probe?.claims ?? []) push(`probe|probe|${p.subject}: ${p.claim}`, `${p.subject}: ${p.claim}`, p.verification)
  const batches = [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))]
  await pool(batches, 2, (b, bi) =>
    call(`judge-${bi + 1}.json`, judgePrompt(b.map((it, i) => ({ id: `J${i + 1}`, claim: it.claim, quotes: it.quotes }))), judgeSchema, {
      items: b.map((it, i) => ({ id: `J${i + 1}`, key: it.key })),
    }),
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
