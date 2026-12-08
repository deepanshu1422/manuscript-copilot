/** Builds data/chapters-seeded.json by applying evals/golden/seeded-errors.json to data/chapters.json. */
import { readFileSync, writeFileSync } from 'node:fs'

const book = JSON.parse(readFileSync(new URL('../data/chapters.json', import.meta.url), 'utf8'))
const golden = JSON.parse(readFileSync(new URL('../evals/golden/seeded-errors.json', import.meta.url), 'utf8'))

for (const e of golden.errors) {
  const ch = book.chapters.find((c: { id: string }) => c.id === e.chapter)
  const hits = ch.paragraphs.filter((p: string) => p.includes(e.find)).length
  if (hits !== 1) throw new Error(`${e.id}: expected exactly 1 match in ${e.chapter}, got ${hits}`)
  ch.paragraphs = ch.paragraphs.map((p: string) => p.replace(e.find, e.replace))
  const src = book.chapters.find((c: { id: string }) => c.id === e.contradicts.chapter)
  if (!src.paragraphs.some((p: string) => p.includes(e.contradicts.quote))) throw new Error(`${e.id}: contradicted quote not found`)
}
book.title += ' (seeded variant)'
book.source += ` Seeded variant: ${golden.errors.length} continuity errors were deliberately injected for evaluation (see evals/golden/seeded-errors.json).`
writeFileSync(new URL('../data/chapters-seeded.json', import.meta.url), JSON.stringify(book, null, 2))
console.log(`seeded ${golden.errors.length} errors`)
