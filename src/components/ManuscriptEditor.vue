<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Highlights, docTextIndex, highlightKey, locate } from '../editor/highlight'
import { books, fixtures } from '../data'
import { chapterKey, lsDel, lsSet, store, words } from '../store'

const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | undefined
function flash(msg: string) {
  notice.value = msg
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 3500)
}

const chapter = computed(() => books[store.variant].chapters.find((c) => c.id === store.chapter)!)
const idx = computed(() => books[store.variant].chapters.findIndex((c) => c.id === store.chapter))

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function initialContent() {
  try {
    const raw = localStorage.getItem(`mc:v1:${chapterKey(store.variant, store.chapter)}`)
    if (raw) return JSON.parse(raw).json
  } catch {
    /* fall through to pristine text */
  }
  return chapter.value.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
const editor = useEditor({
  content: initialContent(),
  extensions: [StarterKit.configure({ heading: false, codeBlock: false, code: false }), Placeholder.configure({ placeholder: 'Begin your chapter...' }), Highlights],
  editorProps: { attributes: { spellcheck: 'true', 'aria-label': 'Manuscript editor' } },
  onUpdate: ({ editor: ed }) => {
    const ch = store.chapter
    const variant = store.variant
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      const text = docTextIndex(ed.state.doc).text
      lsSet(chapterKey(variant, ch), { json: ed.getJSON(), text })
      store.texts[ch] = text
      store.savedAt = new Date()
    }, 500)
  },
  onCreate: () => applyFlags(),
})

function applyFlags() {
  const ed = editor.value
  if (!ed) return
  const ranges = fixtures.continuity[store.variant].flags
    .filter((f) => f.verification.status !== 'rejected' && !store.dismissed.includes(`${store.variant}:${f.summary}`))
    .flatMap((f) => [f.evidence, f.conflictsWith].filter((e) => e.chapter === store.chapter))
    .map((e) => locate(ed.state.doc, e.quote))
    .filter((r): r is { from: number; to: number } => Boolean(r))
  ed.view.dispatch(ed.state.tr.setMeta(highlightKey, { flags: ranges }))
}

function loadChapter() {
  const ed = editor.value
  if (!ed) return
  ed.commands.setContent(initialContent(), { emitUpdate: false })
  ed.view.dispatch(ed.state.tr.setMeta(highlightKey, { jump: null }))
  applyFlags()
  document.querySelector('.editor-scroll')?.scrollTo({ top: 0 })
}

watch(() => [store.chapter, store.variant], loadChapter)
watch(() => store.dismissed.length, applyFlags)
watch(
  () => store.jump?.nonce,
  () => {
    const j = store.jump
    const ed = editor.value
    if (!j || !ed) return
    // wait a tick in case the chapter is being swapped
    requestAnimationFrame(() => {
      const r = locate(ed.state.doc, j.quote)
      if (!r) {
        flash('That passage is no longer in the manuscript. It may have been edited since the analysis ran.')
        return
      }
      ed.view.dispatch(ed.state.tr.setMeta(highlightKey, { jump: r }))
      const dom = ed.view.domAtPos(r.from).node as HTMLElement
      const el = dom.nodeType === 3 ? dom.parentElement : dom
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  },
)

function resetChapter() {
  if (!confirm('Discard your edits to this chapter and restore the original text?')) return
  lsDel(chapterKey(store.variant, store.chapter))
  store.texts[store.chapter] = chapter.value.paragraphs.join('\n\n')
  loadChapter()
}

const savedLabel = computed(() => (store.savedAt ? `Saved ${store.savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Autosave on'))
onBeforeUnmount(() => editor.value?.destroy())
</script>

<template>
  <div class="editor-wrap">
    <div class="editor-scroll">
      <article class="page">
        <header class="chapter-head">
          <div class="eyebrow">{{ books[store.variant].title }}</div>
          <h1 class="serif">{{ chapter.title }}</h1>
          <div class="meta faint">
            <span>{{ words(store.chapter).toLocaleString() }} words</span>
            <span>·</span>
            <span>{{ savedLabel }}</span>
            <button class="btn ghost small" title="Restore original text" @click="resetChapter">Restore</button>
          </div>
        </header>
        <EditorContent :editor="editor" />
        <nav class="pager">
          <button class="btn" :disabled="idx === 0" @click="store.chapter = books[store.variant].chapters[idx - 1].id">← Previous</button>
          <button class="btn" :disabled="idx === books[store.variant].chapters.length - 1" @click="store.chapter = books[store.variant].chapters[idx + 1].id">Next →</button>
        </nav>
      </article>
    </div>
    <transition name="fade"><div v-if="notice" class="notice">{{ notice }}</div></transition>
  </div>
</template>

<style scoped>
.editor-wrap { position: relative; height: 100%; min-width: 0; }
.editor-scroll { height: 100%; overflow-y: auto; padding: 32px 24px 80px; }
.page {
  max-width: 700px;
  margin: 0 auto;
  background: var(--paper);
  border: 1px solid var(--rule);
  border-radius: 6px;
  box-shadow: var(--shadow);
  padding: 56px 72px 48px;
}
.chapter-head { text-align: center; margin-bottom: 36px; }
.eyebrow { font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-3); }
h1 { font-weight: 400; font-size: 32px; margin: 8px 0 10px; letter-spacing: 0.01em; }
.meta { display: flex; gap: 8px; justify-content: center; align-items: center; font-size: 12px; }
.pager { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 20px; border-top: 1px solid var(--rule); }
.pager .btn:disabled { opacity: 0.4; cursor: default; }
.notice {
  position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%);
  background: var(--ink); color: var(--paper); padding: 10px 14px; border-radius: 10px; font-size: 13px; max-width: 90%;
  box-shadow: var(--shadow);
}
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (max-width: 760px) {
  .editor-scroll { padding: 12px 8px 60px; }
  .page { padding: 32px 20px; }
  :deep(.ProseMirror) { font-size: 17px; }
}
</style>
