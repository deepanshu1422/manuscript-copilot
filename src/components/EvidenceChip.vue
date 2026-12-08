<script setup lang="ts">
import { computed } from 'vue'
import { jumpTo } from '../store'

const props = defineProps<{
  evidence: { chapter: string; quote: string; status?: string; foundIn?: string }
  label?: string
}>()
const ch = computed(() => props.evidence.foundIn ?? props.evidence.chapter)
const icon = computed(() => (props.evidence.status === 'rejected' ? '✕' : props.evidence.status === 'relocated' ? '↪' : props.evidence.status ? '✓' : '❝'))
const title = computed(() => {
  const s = props.evidence.status
  if (s === 'rejected') return 'Quote not found in the manuscript'
  if (s === 'relocated') return `Cited ${props.evidence.chapter}, found in ${props.evidence.foundIn}`
  if (s === 'verified_fuzzy') return 'Quote matched approximately'
  if (s === 'verified') return 'Quote found verbatim. Click to show it in the manuscript'
  return 'Show in manuscript'
})
</script>

<template>
  <button
    class="chip"
    :class="evidence.status"
    :disabled="evidence.status === 'rejected'"
    :title="title"
    @click="jumpTo(ch, evidence.quote)"
  >
    <span class="icon">{{ icon }}</span>
    <span class="ch">{{ label ?? ch.replace('ch', 'Ch ') }}</span>
    <span class="q serif">“{{ evidence.quote }}”</span>
  </button>
</template>

<style scoped>
.chip {
  display: flex;
  align-items: baseline;
  gap: 7px;
  width: 100%;
  text-align: left;
  border: 1px solid var(--rule);
  background: var(--panel);
  border-radius: 8px;
  padding: 6px 9px;
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.45;
  transition: border-color 0.15s, background 0.15s;
}
.chip:hover:not(:disabled) { border-color: var(--hl-ring); background: var(--paper); }
.chip:disabled { cursor: not-allowed; opacity: 0.75; }
.icon { color: var(--ok); font-weight: 700; font-size: 11px; flex: none; }
.chip.rejected .icon { color: var(--bad); }
.chip.relocated .icon, .chip.verified_fuzzy .icon { color: var(--warn); }
.ch { flex: none; font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--ink-3); }
.q { font-style: italic; color: var(--ink-2); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.chip.rejected .q { text-decoration: line-through; }
</style>
