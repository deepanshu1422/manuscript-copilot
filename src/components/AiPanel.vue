<script setup lang="ts">
import { store, type Tab } from '../store'
import { fixtures } from '../data'
import BibleTab from './BibleTab.vue'
import ContinuityTab from './ContinuityTab.vue'
import StoryboardTab from './StoryboardTab.vue'
import GuardTab from './GuardTab.vue'
import EvalsTab from './EvalsTab.vue'

const tabs: { id: Tab; label: string }[] = [
  { id: 'bible', label: 'Story Bible' },
  { id: 'continuity', label: 'Continuity' },
  { id: 'storyboard', label: 'Storyboard' },
  { id: 'guard', label: 'Guard' },
  { id: 'evals', label: 'Evals' },
]
const count = (id: Tab) => (id === 'continuity' && store.variant === 'seeded' ? fixtures.continuity.seeded.flags.filter((f) => f.verification.status !== 'rejected').length : 0)
</script>

<template>
  <aside class="panel" aria-label="AI assistant">
    <div class="panel-head">
      <div class="title"><span class="spark">✦</span> Copilot <span class="faint">suggests, never writes</span></div>
      <div class="tabs" role="tablist">
        <button v-for="t in tabs" :key="t.id" role="tab" :aria-selected="store.tab === t.id" :class="{ on: store.tab === t.id }" @click="store.tab = t.id">
          {{ t.label }}<span v-if="count(t.id)" class="n">{{ count(t.id) }}</span>
        </button>
      </div>
    </div>
    <div class="panel-body">
      <BibleTab v-if="store.tab === 'bible'" />
      <ContinuityTab v-else-if="store.tab === 'continuity'" />
      <StoryboardTab v-else-if="store.tab === 'storyboard'" />
      <GuardTab v-else-if="store.tab === 'guard'" />
      <EvalsTab v-else />
    </div>
  </aside>
</template>

<style scoped>
.panel { height: 100%; display: flex; flex-direction: column; border-left: 1px solid var(--rule); background: var(--panel); min-width: 0; }
.panel-head { padding: 14px 14px 0; border-bottom: 1px solid var(--rule); }
.title { font-weight: 600; display: flex; gap: 6px; align-items: baseline; }
.title .faint { font-weight: 400; font-size: 12px; }
.spark { color: var(--accent); }
.tabs { display: flex; gap: 2px; margin-top: 10px; overflow-x: auto; }
.tabs button { border: 0; background: transparent; padding: 8px 7px; font-size: 12.5px; font-weight: 500; color: var(--ink-2); border-bottom: 2px solid transparent; white-space: nowrap; display: flex; align-items: center; gap: 5px; }
.tabs button.on { color: var(--ink); border-bottom-color: var(--accent); }
.n { background: var(--bad); color: #fff; border-radius: 999px; font-size: 10px; padding: 0 5px; line-height: 16px; }
.panel-body { flex: 1; overflow-y: auto; padding: 14px; }
</style>
