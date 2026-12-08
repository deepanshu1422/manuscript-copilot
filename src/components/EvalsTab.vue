<script setup lang="ts">
import { fixtures } from '../data'

const e = fixtures.evals
const desc = Object.fromEntries(fixtures.golden.errors.map((x) => [x.id, x.description]))
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const rows: { label: string; value: string; note: string; good?: boolean }[] = [
  { label: 'Continuity recall', value: pct(e.continuity.guarded.recall), note: `${e.continuity.guarded.detected.length}/${e.continuity.goldErrors} injected errors caught` },
  { label: 'Continuity precision', value: pct(e.continuity.guarded.precision), note: `${e.continuity.guarded.truePositiveFlags}/${e.continuity.guarded.flags} flags were real errors` },
  { label: 'False alarms, original text', value: String(e.continuity.originalManuscriptFalseAlarms), note: 'flags raised on the untouched novel' },
  { label: 'Retrieval recall', value: pct(e.continuity.retrievalRecall), note: `contradicted passage was in the retrieved context (${e.continuity.retrievalHits})` },
  { label: 'Citation verification', value: pct(e.citations.rate), note: `${e.citations.quotesFound}/${e.citations.quotes} model quotes found in the text` },
  { label: 'Guard catch rate', value: pct(e.guardStressTest.corruptionCatchRate), note: 'corrupted / spliced / invented quotes rejected' },
  { label: 'Guard false rejects', value: pct(1 - e.guardStressTest.benignAcceptRate), note: 'harmless typography / one-word slips rejected' },
  { label: 'Character extraction F1', value: pct(e.characters.f1), note: `P ${pct(e.characters.precision)} · R ${pct(e.characters.recall)} vs ${e.characters.gold} hand-labelled characters` },
  { label: 'First appearance accuracy', value: pct(e.characters.firstAppearanceAccuracy), note: 'correct chapter of first appearance' },
  { label: 'Key-fact recall', value: pct(e.characters.keyFactRecall), note: `${e.characters.keyFactsFound} hand-labelled facts captured with matching evidence` },
]
</script>

<template>
  <div>
    <div class="card meta small">
      <b>{{ e.llm.llmCalls }} real model calls</b> ({{ e.llm.models.join(', ') }} via {{ e.llm.provider }}), {{ e.llm.retriever }} retrieval, median {{ (e.llm.medianLatencyMs / 1000).toFixed(1) }}s per call.
      Reproduce with <span class="mono">npm run eval</span>.
    </div>

    <table class="metrics">
      <tr v-for="r in rows" :key="r.label">
        <td><div>{{ r.label }}</div><div class="faint small">{{ r.note }}</div></td>
        <td class="v serif">{{ r.value }}</td>
      </tr>
    </table>

    <div class="section-title">Injected errors</div>
    <div class="errs">
      <div v-for="p in e.continuity.perError" :key="p.id" class="err" :class="{ hit: p.detected }">
        <span class="mark">{{ p.detected ? '✓' : '✕' }}</span>
        <div>
          <div class="small"><b>{{ p.id }}</b> · {{ p.type }} · Ch {{ p.chapter.slice(2) }}</div>
          <div class="faint small">{{ desc[p.id] }}</div>
        </div>
      </div>
    </div>

    <div class="section-title">Misses, honestly</div>
    <ul class="small muted misses">
      <li v-for="id in e.continuity.guarded.missed" :key="id">
        Continuity missed {{ id }} ({{ desc[id] }})
        <template v-if="e.continuity.retrievalMissed.includes(id)"> The contradicted passage was never retrieved into context, so the model could not see both sides: a retrieval miss, not a reasoning miss.</template>
      </li>
      <li v-if="e.continuity.guarded.flags > e.continuity.guarded.truePositiveFlags">The one false positive flags Austen's own in-world gossip ("five sisters and a cousin") against the actual party. Arguably a fair catch, scored as wrong.</li>
      <li v-if="e.characters.missed.length">Characters not extracted as separate people: {{ e.characters.missed.join(', ') }}.</li>
      <li v-if="e.characters.keyFactsMissed.length">Key facts missed: {{ e.characters.keyFactsMissed.join('; ') }}.</li>
      <li>Small golden set (10 errors, {{ e.characters.gold }} characters, 12 facts) on one book: treat the numbers as a smoke test, not a benchmark.</li>
    </ul>
  </div>
</template>

<style scoped>
.small { font-size: 12px; }
.meta { margin-bottom: 10px; }
.metrics { width: 100%; border-collapse: collapse; }
.metrics td { padding: 9px 2px; border-bottom: 1px solid var(--rule); vertical-align: top; font-size: 13px; }
.metrics td.v { text-align: right; font-size: 20px; white-space: nowrap; padding-left: 10px; }
.errs { display: flex; flex-direction: column; gap: 6px; }
.err { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border: 1px solid var(--rule); border-radius: 10px; background: var(--paper); }
.mark { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; flex: none; background: var(--bad-soft); color: var(--bad); }
.err.hit .mark { background: var(--ok-soft); color: var(--ok); }
.misses { padding-left: 16px; }
.misses li { margin-bottom: 6px; }
</style>
