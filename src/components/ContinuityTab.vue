<script setup lang="ts">
import { computed } from 'vue'
import { fixtures } from '../data'
import { store } from '../store'
import EvidenceChip from './EvidenceChip.vue'
import VerificationBadge from './VerificationBadge.vue'

const flags = computed(() => fixtures.continuity[store.variant].flags.filter((f) => f.verification.status !== 'rejected'))
const active = computed(() => flags.value.filter((f) => !isDismissed(f.summary)))
const dismissedCount = computed(() => flags.value.length - active.value.length)
const isDismissed = (s: string) => store.dismissed.includes(`${store.variant}:${s}`)
function dismiss(s: string) {
  store.dismissed.push(`${store.variant}:${s}`)
}
function restore() {
  store.dismissed = store.dismissed.filter((d) => !d.startsWith(`${store.variant}:`))
}
const ev = fixtures.evals.continuity
const pct = (x: number) => `${Math.round(x * 100)}%`
const typeIcon: Record<string, string> = { name: 'Aa', age: '#', appearance: '◐', timeline: '⏱', relationship: '⚭', place: '⌖', wealth: '£', other: '•' }
</script>

<template>
  <div>
    <div class="intro card">
      <div v-if="store.variant === 'original'">
        <b>No contradictions found</b> in the original eight chapters (0 false alarms).
        <p class="muted">Classic novels are carefully edited, so to show detection the app ships a <b>seeded</b> copy with 10 injected continuity errors.</p>
        <button class="btn" @click="store.variant = 'seeded'">Switch to seeded manuscript →</button>
      </div>
      <div v-else class="stats">
        <div><div class="big">{{ ev.guarded.detected.length }}/{{ ev.goldErrors }}</div><div class="faint">errors caught</div></div>
        <div><div class="big">{{ pct(ev.guarded.precision) }}</div><div class="faint">precision</div></div>
        <div><div class="big">{{ ev.originalManuscriptFalseAlarms }}</div><div class="faint">false alarms on original</div></div>
      </div>
    </div>
    <p class="faint how">
      Each chapter is checked against passages retrieved from earlier chapters (TF-IDF retrieval), and every flag must quote both sides. Flags are suggestions: dismiss what you meant on purpose.
    </p>

    <div v-for="f in active" :key="f.summary" class="flag card" :class="[f.severity, { here: f.chapter === store.chapter }]">
      <div class="head">
        <span class="type" :title="f.type">{{ typeIcon[f.type] ?? '•' }}</span>
        <span class="badge accent">{{ f.type }}</span>
        <span class="badge" :class="f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'warn' : ''">{{ f.severity }}</span>
        <span class="faint ch">Ch {{ f.chapter.slice(2) }}</span>
        <VerificationBadge :v="f.verification" />
      </div>
      <div class="summary">{{ f.summary }}</div>
      <EvidenceChip :evidence="f.verification.evidence[0]" label="Here" />
      <EvidenceChip :evidence="f.verification.evidence[1]" :label="`Vs Ch ${f.conflictsWith.chapter.slice(2)}`" />
      <div class="suggestion"><span class="k">Suggestion</span> {{ f.suggestion }}</div>
      <div class="actions">
        <button class="btn small" @click="dismiss(f.summary)">Dismiss (intentional)</button>
      </div>
    </div>
    <div v-if="store.variant === 'seeded' && !active.length" class="faint">All flags dismissed.</div>
    <button v-if="dismissedCount" class="btn ghost small" @click="restore">Restore {{ dismissedCount }} dismissed flag(s)</button>
  </div>
</template>

<style scoped>
.intro { margin-bottom: 10px; }
.intro p { margin: 6px 0 10px; font-size: 13px; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; }
.big { font-family: var(--serif); font-size: 26px; line-height: 1.1; }
.stats .faint { font-size: 11.5px; }
.how { font-size: 12px; margin: 0 2px 12px; }
.flag { margin-bottom: 10px; border-left: 3px solid var(--warn); }
.flag.high { border-left-color: var(--bad); }
.flag.low { border-left-color: var(--rule-2); }
.flag.here { box-shadow: 0 0 0 2px var(--accent-soft); }
.head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.type { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; background: var(--rule); font-size: 11px; font-weight: 700; }
.ch { margin-left: auto; font-size: 12px; }
.summary { margin: 8px 0 2px; font-size: 13.5px; }
.suggestion { font-size: 12.5px; margin-top: 8px; color: var(--ink-2); }
.k { font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-3); margin-right: 4px; }
.actions { margin-top: 8px; display: flex; justify-content: flex-end; }
</style>
