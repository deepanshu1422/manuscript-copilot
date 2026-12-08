/**
 * Stage 2 of the pipeline (deterministic, no model calls):
 * fixtures/raw/*.json -> hallucination guard -> merged, UI-ready fixtures/*.json
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Beat, Book, CharacterEntry, ContinuityFlag, Evidence, EventEntry, PlaceEntry, Verification } from '../shared/types'
import { bookTextMap } from '../shared/book'
import { summarize, verifyClaim } from '../shared/verifier'

const root = new URL('..', import.meta.url)
const RAW = new URL('fixtures/raw/', root)
const OUT = new URL('fixtures/', root)
const load = <T>(u: URL): T => JSON.parse(readFileSync(u, 'utf8'))
const raw = <T>(f: string) => load<{ meta: Record<string, unknown>; output: T; retrieved?: unknown[]; retriever?: string }>(new URL(f, RAW))
const original = load<Book>(new URL('data/chapters.json', root))
const seeded = load<Book>(new URL('data/chapters-seeded.json', root))
const textsO = bookTextMap(original)
const textsS = bookTextMap(seeded)

type Kind = 'trait' | 'relationship' | 'firstAppearance' | 'place' | 'event' | 'beat' | 'continuity' | 'probe'

// Layer 3 verdicts (LLM judge), if the judge step has run
const judged = new Map<string, { verdict: 'supported' | 'partial' | 'unsupported'; reason: string }>()
for (const f of readdirSync(RAW).filter((f) => f.startsWith('judge-'))) {
  const r = load<{ items: { id: string; key: string }[]; output: { verdicts: { id: string; verdict: 'supported' | 'partial' | 'unsupported'; reason: string }[] } }>(new URL(f, RAW))
  for (const v of r.output.verdicts) {
    const item = r.items.find((i) => i.id === v.id)
    if (item) judged.set(item.key, { verdict: v.verdict, reason: v.reason })
  }
}
interface Rejected {
  kind: Kind
  source: string
  label: string
  verification: Verification
}
const ledger: { kind: Kind; v: Verification }[] = []
const probeLedger: Verification[] = []
const rejected: Rejected[] = []
function check(kind: Kind, source: string, label: string, evidence: Evidence[], texts = textsO, entityNames?: string[]) {
  const v = verifyClaim(evidence, texts, { entityNames })
  const j = judged.get(`${kind}|${source}|${label}`)
  if (j && v.status !== 'rejected') {
    v.judge = j
    if (j.verdict === 'unsupported') {
      v.status = 'rejected'
      v.reasons.push(`judge: quote does not support the claim (${j.reason})`)
    } else if (j.verdict === 'partial') {
      v.status = 'warning'
      v.reasons = v.reasons.filter((r) => !r.startsWith('evidence never mentions'))
      v.reasons.push(`judge: only partly supported (${j.reason})`)
    } else {
      v.status = 'verified'
      v.reasons = v.reasons.filter((r) => !r.startsWith('evidence never mentions'))
    }
  }
  if (kind === 'probe') {
    probeLedger.push(v)
    return v
  }
  ledger.push({ kind, v })
  if (v.status !== 'verified') rejected.push({ kind, source, label, verification: v })
  return v
}

// ---------- Story bible ----------
const chapters = original.chapters.map((c) => c.id)
const perChapter = chapters.map((id) => ({ id, ...raw<{ characters: (Omit<CharacterEntry, 'firstAppearance'> & { firstMention: Evidence })[]; places: PlaceEntry[]; events: Omit<EventEntry, 'chapter'>[] }>(`bible-${id}.json`).output }))
const clusters = raw<{ clusters: { canonical: string; members: string[] }[] }>('clusters.json').output.clusters
const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').trim()
const canonOf = new Map<string, string>()
for (const cl of clusters) for (const m of [cl.canonical, ...cl.members]) canonOf.set(norm(m), cl.canonical)

interface CharOut {
  id: string
  name: string
  aliases: string[]
  chapters: string[]
  firstAppearance: Verification | null
  traits: { text: string; chapter: string; verification: Verification }[]
  relationships: { to: string; kind: string; chapter: string; verification: Verification }[]
}
const chars = new Map<string, CharOut>()
for (const ch of perChapter) {
  for (const c of ch.characters) {
    const canonical = canonOf.get(norm(c.name)) ?? c.name
    let e = chars.get(canonical)
    if (!e) {
      e = { id: norm(canonical).replace(/ /g, '-'), name: canonical, aliases: [], chapters: [], firstAppearance: null, traits: [], relationships: [] }
      chars.set(canonical, e)
    }
    for (const a of [c.name, ...c.aliases]) if (a !== canonical && !e.aliases.some((x) => norm(x) === norm(a))) e.aliases.push(a)
    if (!e.chapters.includes(ch.id)) e.chapters.push(ch.id)
    const names = [canonical, ...e.aliases]
    if (!e.firstAppearance) {
      const v = check('firstAppearance', ch.id, `${canonical}: first appearance`, [c.firstMention])
      if (v.status !== 'rejected') e.firstAppearance = v
    }
    for (const t of c.traits) e.traits.push({ text: t.text, chapter: ch.id, verification: check('trait', ch.id, `${canonical}: ${t.text}`, t.evidence, textsO, names) })
    for (const r of c.relationships) {
      const to = canonOf.get(norm(r.to)) ?? r.to
      e.relationships.push({ to, kind: r.kind, chapter: ch.id, verification: check('relationship', ch.id, `${canonical} -> ${to}: ${r.kind}`, r.evidence, textsO, names) })
    }
  }
}
// Keep proper-noun aliases ("Lizzy", "Miss Bennet"); move descriptive references ("his lady", "my dear") to epithets.
const isProper = (a: string) => /\b\p{Lu}\p{Ll}+/u.test(a.replace(/^(My|The|His|Her|Their|Your|Dear)\b/, ''))
for (const c of chars.values()) {
  const all = c.aliases
  c.aliases = all.filter(isProper)
  ;(c as CharOut & { epithets: string[] }).epithets = all.filter((a) => !isProper(a))
}
const characters = [...chars.values()].sort((a, b) => b.traits.length + b.chapters.length * 3 - (a.traits.length + a.chapters.length * 3))

const placesMap = new Map<string, { name: string; chapters: string[]; mentions: { description: string; chapter: string; verification: Verification }[] }>()
for (const ch of perChapter)
  for (const p of ch.places) {
    const key = norm(p.name)
    const e = placesMap.get(key) ?? { name: p.name, chapters: [], mentions: [] }
    if (!e.chapters.includes(ch.id)) e.chapters.push(ch.id)
    e.mentions.push({ description: p.description, chapter: ch.id, verification: check('place', ch.id, `${p.name}: ${p.description}`, p.evidence) })
    placesMap.set(key, e)
  }
const timeline = perChapter.flatMap((ch) =>
  ch.events.map((ev) => ({ chapter: ch.id, order: ev.order, summary: ev.summary, when: ev.when, verification: check('event', ch.id, ev.summary, ev.evidence) })),
)
const bibleLedger = ledger.length

// ---------- Storyboard ----------
const storyboard = Object.fromEntries(
  chapters.map((id) => [id, raw<{ beats: Beat[] }>(`storyboard-${id}.json`).output.beats.map((b) => ({ ...b, verification: check('beat', id, b.title, b.evidence) }))]),
)
const storyLedger = ledger.length

// ---------- Continuity ----------
function continuity(variant: 'original' | 'seeded') {
  const texts = variant === 'original' ? textsO : textsS
  const files = readdirSync(RAW).filter((f) => f.startsWith(`continuity-${variant}-`))
  const flags = files.flatMap((f) => {
    const r = raw<{ flags: ContinuityFlag[] }>(f)
    const chapter = f.match(/(ch\d+)/)![1]
    return r.output.flags.map((fl) => ({ ...fl, chapter, verification: check('continuity', `${variant}/${chapter}`, fl.summary, [fl.evidence, fl.conflictsWith], texts) }))
  })
  flags.sort((a, b) => Number(a.chapter.slice(2)) - Number(b.chapter.slice(2)))
  const retrieval = Object.fromEntries(files.map((f) => [f.match(/(ch\d+)/)![1], raw(f).retrieved]))
  return { flags, retrieval }
}
const contOriginal = continuity('original')
const contSeeded = continuity('seeded')

// ---------- Hallucination stress test (naive prompt) ----------
const probe = existsSync(new URL('probe.json', RAW))
  ? raw<{ claims: { subject: string; claim: string; evidence: Evidence[] }[] }>('probe.json').output.claims.map((c) => ({
      ...c,
      verification: check('probe', 'probe', `${c.subject}: ${c.claim}`, c.evidence),
    }))
  : []

// ---------- Meta ----------
const metas = readdirSync(RAW).filter((f) => f.endsWith('.json')).map((f) => raw(f).meta as { model: string; costUsd?: number; durationMs: number; provider: string; inputTokens?: number; outputTokens?: number })
const meta = {
  generatedAt: new Date().toISOString(),
  llmCalls: metas.length,
  provider: [...new Set(metas.map((m) => m.provider))].join(', '),
  models: [...new Set(metas.map((m) => m.model))],
  totalCostUsd: +metas.reduce((a, m) => a + (m.costUsd ?? 0), 0).toFixed(3),
  totalInputTokens: metas.reduce((a, m) => a + (m.inputTokens ?? 0), 0),
  totalOutputTokens: metas.reduce((a, m) => a + (m.outputTokens ?? 0), 0),
  medianLatencyMs: metas.map((m) => m.durationMs).sort((a, b) => a - b)[Math.floor(metas.length / 2)],
  retriever: raw('continuity-seeded-ch2.json').retriever,
}

const guard = {
  overall: summarize(ledger.map((l) => l.v)),
  bible: summarize(ledger.slice(0, bibleLedger).map((l) => l.v)),
  storyboard: summarize(ledger.slice(bibleLedger, storyLedger).map((l) => l.v)),
  continuity: summarize(ledger.slice(storyLedger).map((l) => l.v)),
  judge: {
    judged: [...ledger.map((l) => l.v), ...probeLedger].filter((v) => v.judge).length,
    supported: [...ledger.map((l) => l.v), ...probeLedger].filter((v) => v.judge?.verdict === 'supported').length,
    partial: [...ledger.map((l) => l.v), ...probeLedger].filter((v) => v.judge?.verdict === 'partial').length,
    unsupported: [...ledger.map((l) => l.v), ...probeLedger].filter((v) => v.judge?.verdict === 'unsupported').length,
  },
  probe: { stats: summarize(probeLedger), claims: probe },
  flagged: rejected.filter((r) => r.kind !== 'probe'),
}

const write = (name: string, data: unknown) => writeFileSync(new URL(name, OUT), JSON.stringify(data, null, 1))
write('bible.json', { characters, places: [...placesMap.values()], timeline })
write('storyboard.json', storyboard)
write('continuity.json', { original: contOriginal, seeded: contSeeded })
write('guard.json', guard)
write('meta.json', meta)
console.log('fixtures written', meta, guard.overall)
