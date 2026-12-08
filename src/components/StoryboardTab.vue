<script setup lang="ts">
import { computed } from 'vue'
import { books, fixtures } from '../data'
import { jumpTo, store } from '../store'
import EvidenceChip from './EvidenceChip.vue'

const beats = computed(() => (fixtures.storyboard[store.chapter] ?? []).filter((b) => b.verification.status !== 'rejected'))
const title = computed(() => books.original.chapters.find((c) => c.id === store.chapter)?.title)

const initial = (w: string) => w.replace(/^(Mr|Mrs|Miss|Sir|Lady|Colonel|Captain)\.? /, '').match(/\p{Lu}/u)?.[0] ?? '·'
// mood -> a calm hue, so the board reads like a colour script
function hue(mood: string) {
  const m = mood.toLowerCase()
  if (/tense|awkward|cold|mortif|slight|wound|insult|proud|disdain/.test(m)) return 8
  if (/anx|worr|concern|uneas|ill|sick/.test(m)) return 32
  if (/joy|delight|festive|lively|gay|bright|cheer|excit/.test(m)) return 45
  if (/tender|warm|affection|intimate|fond/.test(m)) return 340
  if (/comic|ironic|wry|teasing|satir|playful|mock/.test(m)) return 270
  if (/calm|quiet|reflect|thought|domestic/.test(m)) return 190
  return 140
}
</script>

<template>
  <div>
    <p class="faint intro">
      {{ title }} as {{ beats.length }} scene beats: who, where, what, and the mood. A starting point for sketching or a cover brief. It describes your scenes, it never writes them.
    </p>
    <div class="board">
      <div v-for="(b, i) in beats" :key="i" class="beat" :style="{ '--h': hue(b.mood) }">
        <div class="frame" role="button" tabindex="0" :title="'Show this beat in the manuscript'" @click="jumpTo(store.chapter, b.verification.evidence[0].quote)" @keydown.enter="jumpTo(store.chapter, b.verification.evidence[0].quote)">
          <span class="n serif">{{ i + 1 }}</span>
          <span class="where">{{ b.where }}</span>
          <div class="figures">
            <span v-for="w in b.who.slice(0, 5)" :key="w" class="fig" :title="w">{{ initial(w) }}</span>
          </div>
        </div>
        <div class="text">
          <div class="t serif">{{ b.title }}</div>
          <div class="mood">{{ b.mood }}</div>
          <div class="what">{{ b.what }}</div>
          <div class="who faint">{{ b.who.join(', ') }}</div>
          <EvidenceChip :evidence="b.verification.evidence[0]" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.intro { font-size: 12.5px; margin: 0 2px 12px; }
.board { display: grid; grid-template-columns: 1fr; gap: 12px; }
.beat { border: 1px solid var(--rule); border-radius: 12px; overflow: hidden; background: var(--paper); }
.frame {
  position: relative;
  height: 92px;
  cursor: pointer;
  background:
    radial-gradient(120% 90% at 20% 110%, hsl(var(--h) 45% 55% / 0.35), transparent 60%),
    linear-gradient(135deg, hsl(var(--h) 40% 88%), hsl(calc(var(--h) + 30) 35% 80%));
}
:root[data-theme='dark'] .frame { background: linear-gradient(135deg, hsl(var(--h) 25% 22%), hsl(calc(var(--h) + 30) 25% 16%)); }
@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) .frame { background: linear-gradient(135deg, hsl(var(--h) 25% 22%), hsl(calc(var(--h) + 30) 25% 16%)); } }
.n { position: absolute; top: 8px; left: 10px; font-size: 22px; color: hsl(var(--h) 35% 30%); opacity: 0.8; }
:root[data-theme='dark'] .n { color: hsl(var(--h) 40% 75%); }
.where { position: absolute; top: 12px; right: 10px; font-size: 10.5px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; background: rgba(255,255,255,.6); color: #333; padding: 2px 7px; border-radius: 999px; max-width: 70%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.figures { position: absolute; bottom: 10px; left: 12px; display: flex; gap: 4px; }
.fig { width: 26px; height: 26px; border-radius: 50%; background: rgba(255,255,255,.75); color: #3a3530; display: grid; place-items: center; font-family: var(--serif); font-size: 13px; box-shadow: 0 1px 2px rgba(0,0,0,.1); }
.text { padding: 10px 12px 12px; }
.t { font-size: 16px; }
.mood { font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: hsl(var(--h) 40% 40%); margin: 2px 0 6px; }
:root[data-theme='dark'] .mood { color: hsl(var(--h) 50% 70%); }
.what { font-size: 13px; }
.who { font-size: 12px; margin-top: 4px; }
</style>
