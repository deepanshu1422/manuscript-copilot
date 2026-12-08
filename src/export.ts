/** Export the current manuscript as a print-ready HTML book (title page, page breaks, running layout). */
import { books, type Variant } from './data'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function bookHtml(variant: Variant, texts: Record<string, string>): string {
  const b = books[variant]
  const chapters = b.chapters
    .map((c) => {
      const paras = (texts[c.id] ?? c.paragraphs.join('\n\n')).split(/\n\n+/).map((p) => `<p>${esc(p)}</p>`).join('\n')
      return `<section class="chapter"><h2>${esc(c.title)}</h2>\n${paras}</section>`
    })
    .join('\n')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(b.title)}</title>
<style>
@page { size: 5.5in 8.5in; margin: 0.75in 0.6in 0.8in; @bottom-center { content: counter(page); font: 9pt Georgia, serif; } }
body { font: 11pt/1.5 Georgia, 'Times New Roman', serif; color: #111; max-width: 34em; margin: 2em auto; }
.title-page { text-align: center; page-break-after: always; padding-top: 30vh; }
.title-page h1 { font-weight: normal; font-size: 26pt; margin: 0; } .title-page p { font-style: italic; }
.chapter { page-break-before: always; } .chapter h2 { text-align: center; font-weight: normal; font-size: 15pt; margin: 2.5em 0 2em; letter-spacing: .05em; }
p { margin: 0; text-indent: 1.5em; text-align: justify; hyphens: auto; orphans: 2; widows: 2; } h2 + p { text-indent: 0; }
.colophon { page-break-before: always; font-size: 9pt; color: #555; }
</style></head><body>
<div class="title-page"><h1>${esc(b.title)}</h1><p>${esc(b.author)}</p></div>
${chapters}
<div class="colophon"><p>${esc(b.source)}</p><p>Typeset with Manuscript Copilot. Print to PDF from your browser for a 5.5×8.5in trade paperback layout.</p></div>
</body></html>`
}

export function downloadBook(variant: Variant, texts: Record<string, string>) {
  const blob = new Blob([bookHtml(variant, texts)], { type: 'text/html' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${books[variant].title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-print.html`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
