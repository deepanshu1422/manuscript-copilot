import { reactive, watch } from 'vue'
import { books, type Variant } from './data'
import { wordCount } from '../shared/book'

const LS = 'mc:v1'
function lsGet<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`${LS}:${k}`)
    return v === null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}
export function lsSet(k: string, v: unknown) {
  try {
    localStorage.setItem(`${LS}:${k}`, JSON.stringify(v))
  } catch {
    /* storage unavailable: autosave is best-effort */
  }
}
export function lsDel(k: string) {
  try {
    localStorage.removeItem(`${LS}:${k}`)
  } catch {
    /* ignore */
  }
}

export type Tab = 'bible' | 'continuity' | 'storyboard' | 'guard' | 'evals'

export interface JumpRequest {
  chapter: string
  quote: string
  nonce: number
}

export const store = reactive({
  variant: lsGet<Variant>('variant', 'original'),
  chapter: lsGet<string>('chapter', 'ch1'),
  tab: lsGet<Tab>('tab', 'bible'),
  theme: lsGet<'system' | 'light' | 'dark'>('theme', 'system'),
  jump: null as JumpRequest | null,
  /** plain text of each chapter for the current variant (kept in sync with the editor) */
  texts: {} as Record<string, string>,
  savedAt: null as Date | null,
  dismissed: lsGet<string[]>('dismissed', []),
  panelOpen: true,
})

export function chapterKey(variant: Variant, chapter: string) {
  return `doc:${variant}:${chapter}`
}

export function loadTexts() {
  const b = books[store.variant]
  const out: Record<string, string> = {}
  for (const c of b.chapters) {
    const saved = lsGet<{ text: string } | null>(chapterKey(store.variant, c.id), null)
    out[c.id] = saved?.text ?? c.paragraphs.join('\n\n')
  }
  store.texts = out
}
loadTexts()

export function words(chapter: string) {
  return wordCount(store.texts[chapter] ?? '')
}

export function jumpTo(chapter: string, quote: string) {
  store.chapter = chapter
  store.jump = { chapter, quote, nonce: Date.now() + Math.random() }
}

watch(() => store.variant, (v) => { lsSet('variant', v); loadTexts() })
watch(() => store.chapter, (v) => lsSet('chapter', v))
watch(() => store.tab, (v) => lsSet('tab', v))
watch(() => store.dismissed, (v) => lsSet('dismissed', v), { deep: true })
watch(
  () => store.theme,
  (t) => {
    lsSet('theme', t)
    if (t === 'system') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', t)
  },
  { immediate: true },
)
