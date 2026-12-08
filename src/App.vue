<script setup lang="ts">
import { computed } from 'vue'
import ChapterSidebar from './components/ChapterSidebar.vue'
import ManuscriptEditor from './components/ManuscriptEditor.vue'
import AiPanel from './components/AiPanel.vue'
import { store } from './store'
import { liveMode } from './data'
import { downloadBook } from './export'

const themeLabel = computed(() => ({ system: 'Auto', light: 'Light', dark: 'Dark' })[store.theme])
function cycleTheme() {
  store.theme = store.theme === 'system' ? 'light' : store.theme === 'light' ? 'dark' : 'system'
}
</script>

<template>
  <div class="app">
    <header class="top">
      <div class="brand"><img src="/favicon.svg" alt="" width="22" height="22" /> <b>Manuscript Copilot</b></div>
      <span class="badge" :class="liveMode ? 'ok' : ''" :title="liveMode ? 'Reading from the Node API' : 'AI outputs are pre-generated, verified fixtures'">{{ liveMode ? 'Live API' : 'Static demo' }}</span>
      <div class="spacer" />
      <button class="btn ghost" title="Export a print-ready book (HTML, print to PDF)" @click="downloadBook(store.variant, store.texts)">Export book</button>
      <button class="btn ghost" :title="`Theme: ${themeLabel}`" @click="cycleTheme">{{ store.theme === 'dark' ? '☾' : store.theme === 'light' ? '☀' : '◐' }} {{ themeLabel }}</button>
      <button class="btn ghost panel-toggle" @click="store.panelOpen = !store.panelOpen">{{ store.panelOpen ? 'Hide' : 'Show' }} copilot</button>
    </header>
    <main class="grid" :class="{ closed: !store.panelOpen }">
      <ChapterSidebar class="side" />
      <ManuscriptEditor />
      <AiPanel v-if="store.panelOpen" />
    </main>
    <footer class="foot faint">
      Built by Deepanshu Udhwani · <a href="https://github.com/deepanshu1422" target="_blank" rel="noopener">github.com/deepanshu1422</a>
    </footer>
  </div>
</template>

<style scoped>
.app { height: 100vh; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
.top { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid var(--rule); background: var(--paper); }
.brand { display: flex; align-items: center; gap: 8px; font-size: 15px; }
.spacer { flex: 1; }
.grid { display: grid; grid-template-columns: 250px minmax(0, 1fr) 400px; grid-template-rows: minmax(0, 1fr); min-height: 0; overflow: hidden; }
.grid.closed { grid-template-columns: 250px minmax(0, 1fr); }
.foot { font-size: 12px; text-align: center; padding: 6px; border-top: 1px solid var(--rule); background: var(--paper); }
@media (max-width: 1100px) {
  .grid { grid-template-columns: 210px minmax(0, 1fr) 340px; }
}
@media (max-width: 860px) {
  .app { height: auto; min-height: 100vh; }
  .grid, .grid.closed { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; overflow: visible; }
  .grid > * { min-width: 0; }
  .top { flex-wrap: wrap; gap: 4px 8px; padding: 8px 12px; }
  .top .badge, .panel-toggle { display: none; }
  .side { height: auto; border-right: 0; border-bottom: 1px solid var(--rule); }
  .grid > :deep(.editor-wrap) { height: 75vh; }
  .grid > :deep(.panel) { height: auto; border-left: 0; border-top: 1px solid var(--rule); }
}
</style>
