<script setup lang="ts">
import { computed, ref } from 'vue'
import { fixtures } from '../data'
import { store } from '../store'
import { verifyClaim } from '../../shared/verifier'
import type { Verification } from '../../shared/types'
import EvidenceChip from './EvidenceChip.vue'
import VerificationBadge from './VerificationBadge.vue'

const g = fixtures.guard
const st = fixtures.evals.guardStressTest
const o = g.overall
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

// Live verifier: runs the same shared code as the pipeline, in the browser, against the CURRENT text (including your edits)
const quote = ref('the beautiful expression of her dark eyes')
const result = ref<Verification | null>(null)
function runVerify() {
  const texts = new Map(Object.entries(store.texts))
  result.value = verifyClaim([{ chapter: store.chapter, quote: quote.value }], texts)
}
runVerify()
const statusText = computed(() => {
  const e = result.value?.evidence[0]
  if (!e) return ''
  return {
    verified: `Found verbatim in Chapter ${e.foundIn?.slice(2)}.`,
    verified_fuzzy: `Found with ${(e.score * 100).toFixed(0)}% token similarity in Chapter ${e.foundIn?.slice(2)}.`,
    relocated: `Not in this chapter, but found in Chapter ${e.foundIn?.slice(2)} (citation would be corrected).`,
    rejected: 'Not found anywhere in the manuscript. A claim citing this would be dropped.',
  }[e.status]
})
const flagged = computed(() => g.flagged.filter((f) => f.verification.status === 'rejected').concat(g.flagged.filter((f) => f.verification.status === 'warning')))
</script>

<template>
  <div>
    <div class="hero card">
      <div class="nums">
        <div><div class="big">{{ o.claims }}</div><div class="faint">AI claims</div></div>
        <div><div class="big ok">{{ o.verified }}</div><div class="faint">verified</div></div>
        <div><div class="big warn">{{ o.warnings }}</div><div class="faint">inferred</div></div>
        <div><div class="big bad">{{ o.rejected }}</div><div class="faint">rejected</div></div>
      </div>
      <div class="faint small">Every claim the copilot shows must quote the manuscript. Claims that fail are hidden from the other tabs.</div>
    </div>

    <div class="section-title">Three layers</div>
    <ol class="layers">
      <li>
        <b>Verbatim evidence.</b> Each quote is located in the text after normalising case, punctuation and typography; near-misses use token-level edit distance (≥ 85%).
        <div class="faint">{{ o.quotesExact + o.quotesFuzzy + o.quotesRelocated }}/{{ o.quotes }} quotes found · {{ o.quotesRejected }} not found</div>
      </li>
      <li>
        <b>Entity grounding.</b> A claim about a character must cite text that names them (or sits next to a mention). Otherwise it is marked "inferred".
      </li>
      <li>
        <b>Support judge.</b> An LLM reads only the cited quotes and decides if they really support the claim. Run on {{ g.judge.judged }} claims (all warnings + a sample): {{ g.judge.supported }} supported, {{ g.judge.partial }} partial, {{ g.judge.unsupported }} unsupported (rejected).
      </li>
    </ol>

    <div class="section-title">Try the verifier</div>
    <div class="card">
      <textarea v-model="quote" rows="2" class="serif" aria-label="Quote to verify" @input="runVerify" />
      <div v-if="result" class="vres">
        <VerificationBadge :v="result" />
        <span class="small">{{ statusText }}</span>
      </div>
      <EvidenceChip v-if="result && result.status !== 'rejected'" :evidence="result.evidence[0]" />
      <div class="faint small tip">Runs in your browser on the current text, edits included. Try changing a word or two, or paste a sentence that isn't in the book.</div>
    </div>

    <div class="section-title">Stress test (synthetic, no model)</div>
    <div class="card">
      <div class="faint small">Every verified quote ({{ st.sourceQuotes }}) is corrupted in controlled ways and re-checked.</div>
      <table>
        <tr v-for="t in st.byTransform" :key="t.transform">
          <td>{{ t.transform }}</td>
          <td class="faint">should {{ t.expected }}</td>
          <td class="num">{{ pct(t.rate) }}</td>
        </tr>
      </table>
    </div>

    <div class="section-title">Naive-prompt probe</div>
    <div class="card small">
      Asked for facts the text doesn't give (ages, hair colour, Darcy's first name) with a plain, ungrounded prompt.
      {{ g.probe.stats.claims }} claims came back: {{ g.probe.stats.claims - g.probe.stats.rejected }} cited real passages (all {{ g.probe.stats.quotes }} quotes exist; the judge rated them partly supported), {{ g.probe.stats.rejected }} had no quote (honest "not stated" answers, which the guard leaves out). No invented quotes.
    </div>

    <div class="section-title">Flagged claims ({{ flagged.length }})</div>
    <div v-for="(f, i) in flagged" :key="i" class="card fl">
      <div class="claim-head"><span>{{ f.label }}</span><VerificationBadge :v="f.verification" /></div>
      <div class="faint small">{{ f.kind }} · {{ f.source }}</div>
      <ul class="reasons small"><li v-for="r in f.verification.reasons" :key="r">{{ r }}</li></ul>
      <EvidenceChip v-for="(e, k) in f.verification.evidence" :key="k" :evidence="e" />
    </div>
  </div>
</template>

<style scoped>
.hero .nums { display: grid; grid-template-columns: repeat(4, 1fr); text-align: center; margin-bottom: 8px; }
.big { font-family: var(--serif); font-size: 26px; line-height: 1.15; }
.big.ok { color: var(--ok); } .big.warn { color: var(--warn); } .big.bad { color: var(--bad); }
.small { font-size: 12px; }
.layers { margin: 0; padding-left: 18px; font-size: 13px; display: flex; flex-direction: column; gap: 8px; }
.layers .faint { font-size: 12px; }
textarea { width: 100%; border: 1px solid var(--rule-2); background: var(--panel); border-radius: 8px; padding: 8px; font-size: 14px; resize: vertical; }
.vres { display: flex; gap: 8px; align-items: center; margin-top: 6px; }
.tip { margin-top: 8px; }
table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12.5px; }
td { padding: 5px 0; border-bottom: 1px solid var(--rule); }
td.num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
.fl { margin-bottom: 8px; }
.claim-head { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
.reasons { margin: 6px 0 0; padding-left: 16px; color: var(--ink-2); }
</style>
