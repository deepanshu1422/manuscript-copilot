/**
 * TipTap extension that paints non-destructive decorations over the manuscript:
 *  - one "jump" highlight (evidence the author clicked)
 *  - any number of continuity "flag" underlines
 * Decorations never touch the document, so the author's text and undo history stay clean.
 */
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { findQuote } from '../../shared/spans'

export const highlightKey = new PluginKey<DecorationSet>('mc-highlight')

interface Meta {
  jump?: { from: number; to: number } | null
  flags?: { from: number; to: number }[]
}

export const Highlights = Extension.create({
  name: 'mcHighlights',
  addProseMirrorPlugins() {
    let jump: { from: number; to: number } | null = null
    let flags: { from: number; to: number }[] = []
    const build = (doc: PMNode) =>
      DecorationSet.create(doc, [
        ...flags.map((f) => Decoration.inline(f.from, f.to, { class: 'mc-flag' })),
        ...(jump ? [Decoration.inline(jump.from, jump.to, { class: 'mc-highlight' })] : []),
      ])
    return [
      new Plugin({
        key: highlightKey,
        state: {
          init: (_, { doc }) => build(doc),
          apply(tr, old) {
            const meta = tr.getMeta(highlightKey) as Meta | undefined
            if (meta) {
              if (meta.jump !== undefined) jump = meta.jump
              if (meta.flags !== undefined) flags = meta.flags
              return build(tr.doc)
            }
            if (tr.docChanged) {
              // keep ranges attached to the text as the author edits
              if (jump) jump = { from: tr.mapping.map(jump.from), to: tr.mapping.map(jump.to) }
              flags = flags.map((f) => ({ from: tr.mapping.map(f.from), to: tr.mapping.map(f.to) }))
              return old.map(tr.mapping, tr.doc)
            }
            return old
          },
        },
        props: { decorations: (state) => highlightKey.getState(state) },
      }),
    ]
  },
})

/** Plain text of the doc with "\n\n" between blocks, plus a map from text offsets to document positions. */
export function docTextIndex(doc: PMNode) {
  let text = ''
  const segs: { textStart: number; pos: number; len: number }[] = []
  let first = true
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (!first) text += '\n\n'
      first = false
      node.forEach((child, offset) => {
        if (child.isText && child.text) {
          segs.push({ textStart: text.length, pos: pos + 1 + offset, len: child.text.length })
          text += child.text
        }
      })
      return false
    }
    return true
  })
  const toPos = (off: number, end = false) => {
    for (const s of segs) {
      if (off >= s.textStart && (off < s.textStart + s.len || (end && off === s.textStart + s.len))) return s.pos + (off - s.textStart)
    }
    const last = segs[segs.length - 1]
    return last ? last.pos + last.len : 1
  }
  return { text, toPos }
}

export function locate(doc: PMNode, quote: string): { from: number; to: number } | null {
  const { text, toPos } = docTextIndex(doc)
  const m = findQuote(text, quote)
  if (!m) return null
  return { from: toPos(m.start), to: toPos(m.end, true) }
}
