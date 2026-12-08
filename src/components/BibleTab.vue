<script setup lang="ts">
import { computed, ref } from 'vue'
import { fixtures } from '../data'
import { store } from '../store'
import EvidenceChip from './EvidenceChip.vue'
import VerificationBadge from './VerificationBadge.vue'

const view = ref<'characters' | 'places' | 'timeline'>('characters')
const q = ref('')
const open = ref<string | null>('elizabeth-bennet')
const showInferred = ref(true)
const b = fixtures.bible

const keep = (s: string) => s !== 'rejected' && (showInferred.value || s === 'verified')
const characters = computed(() => {
  const term = q.value.toLowerCase().trim()
  return b.characters.filter((c) => !term || [c.name, ...c.aliases].some((n) => n.toLowerCase().includes(term)))
})
const inChapter = (chs: string[]) => chs.includes(store.chapter)
const timeline = computed(() => {
  const groups: Record<string, typeof b.timeline> = {}
  for (const e of b.timeline) if (keep(e.verification.status)) (groups[e.chapter] ??= []).push(e)
  return Object.entries(groups)
})
const chLabel = (id: string) => `Chapter ${id.slice(2)}`
</script>

<template>
  <div>
    <div class="seg">
      <button :class="{ on: view === 'characters' }" @click="view = 'characters'">Characters <span class="faint">{{ b.characters.length }}</span></button>
      <button :class="{ on: view === 'places' }" @click="view = 'places'">Places <span class="faint">{{ b.places.length }}</span></button>
      <button :class="{ on: view === 'timeline' }" @click="view = 'timeline'">Timeline <span class="faint">{{ b.timeline.length }}</span></button>
    </div>
    <label class="toggle faint"><input v-model="showInferred" type="checkbox" /> Show inferred claims (partly supported)</label>

    <template v-if="view === 'characters'">
      <input v-model="q" class="search" placeholder="Search characters or aliases..." aria-label="Search characters" />
      <div class="list">
        <div v-for="c in characters" :key="c.id" class="char card" :class="{ here: inChapter(c.chapters) }">
          <button class="row" :aria-expanded="open === c.id" @click="open = open === c.id ? null : c.id">
            <span class="avatar serif">{{ c.name.replace(/^(Mr|Mrs|Miss|Sir|Lady|Colonel|Captain)\.? /, '')[0] }}</span>
            <span class="who">
              <span class="name">{{ c.name }}</span>
              <span class="faint small">{{ c.aliases.slice(0, 3).join(' · ') || '—' }}</span>
            </span>
            <span class="chs faint small">{{ c.chapters.map((x) => x.slice(2)).join(', ') }}</span>
          </button>
          <div v-if="open === c.id" class="body">
            <div v-if="c.aliases.length" class="aliases"><span class="k">Also called</span> {{ c.aliases.join(', ') }}</div>
            <div v-if="c.epithets?.length" class="aliases faint"><span class="k">Referred to as</span> {{ c.epithets.join(', ') }}</div>
            <div v-if="c.firstAppearance" class="sub">
              <div class="k">First appearance</div>
              <EvidenceChip :evidence="c.firstAppearance.evidence[0]" />
            </div>
            <div class="sub">
              <div class="k">Traits & facts</div>
              <div v-for="(t, i) in c.traits.filter((t) => keep(t.verification.status))" :key="i" class="claim">
                <div class="claim-head"><span>{{ t.text }}</span><VerificationBadge :v="t.verification" /></div>
                <EvidenceChip v-for="(e, k) in t.verification.evidence" :key="k" :evidence="e" />
              </div>
            </div>
            <div v-if="c.relationships.length" class="sub">
              <div class="k">Relationships</div>
              <div v-for="(r, i) in c.relationships.filter((r) => keep(r.verification.status))" :key="i" class="claim">
                <div class="claim-head"><span><b>{{ r.kind }}</b> · {{ r.to }}</span><VerificationBadge :v="r.verification" /></div>
                <EvidenceChip v-for="(e, k) in r.verification.evidence" :key="k" :evidence="e" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template v-else-if="view === 'places'">
      <div v-for="p in b.places" :key="p.name" class="card place">
        <div class="claim-head"><span class="name">{{ p.name }}</span><span class="faint small">Ch {{ p.chapters.map((x) => x.slice(2)).join(', ') }}</span></div>
        <div v-for="(m, i) in p.mentions.filter((m) => keep(m.verification.status)).slice(0, 3)" :key="i" class="claim">
          <div class="muted">{{ m.description }}</div>
          <EvidenceChip v-for="(e, k) in m.verification.evidence.slice(0, 1)" :key="k" :evidence="e" />
        </div>
      </div>
    </template>

    <template v-else>
      <div v-for="[ch, evs] in timeline" :key="ch" class="tl-group">
        <div class="section-title">{{ chLabel(ch) }}</div>
        <div v-for="e in evs" :key="e.summary" class="tl-item">
          <div class="dot" />
          <div class="tl-body">
            <div><span class="when faint">{{ e.when }}</span></div>
            <div>{{ e.summary }}</div>
            <EvidenceChip :evidence="e.verification.evidence[0]" />
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.seg { display: flex; gap: 4px; background: var(--rule); padding: 3px; border-radius: 9px; }
.seg button { flex: 1; border: 0; background: transparent; border-radius: 7px; padding: 6px; font-size: 12.5px; font-weight: 500; color: var(--ink-2); }
.seg button.on { background: var(--paper); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.toggle { display: flex; gap: 6px; align-items: center; font-size: 12px; margin: 10px 2px; }
.search { width: 100%; border: 1px solid var(--rule-2); background: var(--paper); border-radius: 8px; padding: 7px 10px; margin-bottom: 10px; }
.list { display: flex; flex-direction: column; gap: 6px; }
.char { padding: 0; overflow: hidden; }
.char.here { border-left: 3px solid var(--accent); }
.row { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: transparent; padding: 9px 12px; text-align: left; }
.avatar { width: 30px; height: 30px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); display: grid; place-items: center; font-size: 15px; flex: none; }
.who { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.who .faint { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.name { font-weight: 600; }
.small { font-size: 11.5px; }
.body { padding: 0 12px 12px; border-top: 1px solid var(--rule); }
.k { font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-3); margin-right: 6px; }
.aliases { font-size: 12.5px; margin-top: 10px; }
.sub { margin-top: 12px; }
.claim { margin-top: 8px; }
.claim-head { display: flex; justify-content: space-between; gap: 8px; align-items: flex-start; font-size: 13px; }
.place { margin-bottom: 8px; }
.tl-item { display: flex; gap: 10px; position: relative; padding-bottom: 12px; }
.tl-item::before { content: ''; position: absolute; left: 4px; top: 12px; bottom: 0; width: 1px; background: var(--rule-2); }
.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); margin-top: 6px; flex: none; }
.tl-body { flex: 1; font-size: 13px; min-width: 0; }
.when { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
</style>
