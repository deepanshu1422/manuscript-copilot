import type { Book, Chapter } from './types'

/** Canonical plain-text form of a chapter. All character offsets in the app refer to this string. */
export function chapterText(ch: Chapter): string {
  return ch.paragraphs.join('\n\n')
}

export function wordCount(text: string): number {
  const m = text.match(/[\p{L}\p{N}’']+/gu)
  return m ? m.length : 0
}

export function bookTextMap(book: Book): Map<string, string> {
  return new Map(book.chapters.map((c) => [c.id, chapterText(c)]))
}
