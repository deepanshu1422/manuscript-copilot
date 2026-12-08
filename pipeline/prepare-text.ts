/**
 * Turns the raw Project Gutenberg text (eBook #1342, public domain in the US)
 * into structured chapters: data/chapters.json.
 * Keeps chapters I–VIII, strips illustration captions and _italic_ markers,
 * and re-flows hard-wrapped lines into paragraphs.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const raw = readFileSync(new URL('../raw/pg1342.txt', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const CHAPTERS = 8

// strip [Illustration ...] blocks (may span lines and contain nested brackets)
function stripIllustrations(s: string): string {
  let out = ''
  let i = 0
  while (i < s.length) {
    if (s.startsWith('[Illustration', i)) {
      let depth = 0
      for (; i < s.length; i++) {
        if (s[i] === '[') depth++
        else if (s[i] === ']') { depth--; if (depth === 0) { i++; break } }
      }
      continue
    }
    out += s[i++]
  }
  return out
}

const start = raw.indexOf('It is a truth universally acknowledged')
const end = raw.indexOf('CHAPTER IX.')
const body = stripIllustrations(raw.slice(start, end))
const parts = body.split(/\n\s*CHAPTER [IVXL]+\.\s*\n/)
if (parts.length !== CHAPTERS) throw new Error(`expected ${CHAPTERS} chapters, got ${parts.length}`)

const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']
const chapters = parts.map((p, idx) => {
  const paragraphs = p
    .split(/\n\s*\n/)
    .map((para) => para.replace(/\s*\n\s*/g, ' ').replace(/_/g, '').replace(/\s+/g, ' ').trim())
    .filter((para) => para.length > 0)
    // re-join paragraphs that an illustration caption had split in two
    .reduce<string[]>((acc, para) => {
      const prev = acc[acc.length - 1]
      if (prev && !/[.!?:;”’"\-]$/.test(prev) && /^[a-z]/.test(para)) acc[acc.length - 1] = `${prev} ${para}`
      else acc.push(para)
      return acc
    }, [])
  return { id: `ch${idx + 1}`, number: idx + 1, title: `Chapter ${roman[idx]}`, paragraphs }
})

const out = {
  title: 'Pride and Prejudice',
  author: 'Jane Austen',
  source: 'Project Gutenberg eBook #1342 (https://www.gutenberg.org/ebooks/1342), public domain in the USA. Chapters I–VIII only; illustrations removed.',
  chapters,
}
writeFileSync(new URL('../data/chapters.json', import.meta.url), JSON.stringify(out, null, 2))
for (const c of chapters) console.log(c.id, c.paragraphs.length, 'paras', c.paragraphs.join(' ').split(/\s+/).length, 'words')
