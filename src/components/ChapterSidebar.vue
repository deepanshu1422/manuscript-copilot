<script setup lang="ts">
import { computed } from 'vue'
import { books, fixtures } from '../data'
import { store, words } from '../store'

const chapters = computed(() => books[store.variant].chapters)
const total = computed(() => chapters.value.reduce((a, c) => a + words(c.id), 0))
const flagCount = (id: string) =>
  fixtures.continuity[store.variant].flags.filter((f) => f.chapter === id && f.verification.status !== 'rejected' && !store.dismissed.includes(`${store.variant}:${f.summary}`)).length
</script>

<template>
  <aside class="sidebar">
    <div class="book">
      <div class="title serif">{{ books.original.title }}</div>
      <div class="faint">{{ books.original.author }}</div>
    </div>

    <div class="variant" role="radiogroup" aria-label="Manuscript version">
      <button :class="{ on: store.variant === 'original' }" role="radio" :aria-checked="store.variant === 'original'" @click="store.variant = 'original'">Original</button>
      <button :class="{ on: store.variant === 'seeded' }" role="radio" :aria-checked="store.variant === 'seeded'" @click="store.variant = 'seeded'">Seeded <span class="badge bad">10 errors</span></button>
    </div>

    <div class="section-title">Chapters</div>
    <nav class="list">
      <button v-for="c in chapters" :key="c.id" class="item" :class="{ active: store.chapter === c.id }" @click="store.chapter = c.id">
        <span class="num serif">{{ c.number }}</span>
        <span class="name">{{ c.title }}</span>
        <span v-if="flagCount(c.id)" class="flag" :title="`${flagCount(c.id)} continuity flag(s)`">{{ flagCount(c.id) }}</span>
        <span class="wc faint">{{ words(c.id).toLocaleString() }}</span>
      </button>
    </nav>
    <div class="total faint">{{ total.toLocaleString() }} words · {{ chapters.length }} chapters</div>
    <p class="license faint">
      Text: <em>Pride and Prejudice</em>, Jane Austen. Public domain, via
      <a href="https://www.gutenberg.org/ebooks/1342" target="_blank" rel="noopener">Project Gutenberg</a>. Chapters I-VIII.
      The "seeded" copy contains 10 deliberately injected continuity errors for evaluation.
    </p>
  </aside>
</template>

<style scoped>
.sidebar { height: 100%; overflow-y: auto; padding: 20px 14px; border-right: 1px solid var(--rule); background: var(--panel); }
.book { padding: 0 6px 14px; border-bottom: 1px solid var(--rule); }
.title { font-size: 18px; line-height: 1.25; }
.variant { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 14px; background: var(--rule); padding: 3px; border-radius: 9px; }
.variant button { border: 0; background: transparent; border-radius: 7px; padding: 6px 4px; font-size: 12.5px; font-weight: 500; display: flex; gap: 4px; align-items: center; justify-content: center; color: var(--ink-2); }
.variant button.on { background: var(--paper); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.variant .badge { font-size: 9px; padding: 1px 5px; }
.list { display: flex; flex-direction: column; gap: 1px; }
.item { display: flex; align-items: center; gap: 10px; border: 0; background: transparent; padding: 8px 8px; border-radius: 8px; text-align: left; }
.item:hover { background: var(--rule); }
.item.active { background: var(--paper); box-shadow: inset 2px 0 0 var(--accent); }
.num { width: 18px; color: var(--ink-3); font-size: 15px; text-align: right; }
.name { flex: 1; }
.wc { font-size: 11.5px; font-variant-numeric: tabular-nums; }
.flag { background: var(--bad); color: #fff; font-size: 10.5px; font-weight: 700; border-radius: 999px; min-width: 18px; height: 18px; display: grid; place-items: center; padding: 0 5px; }
.total { font-size: 12px; padding: 10px 8px; border-top: 1px solid var(--rule); margin-top: 8px; }
.license { font-size: 11.5px; line-height: 1.5; padding: 0 8px; }
</style>
