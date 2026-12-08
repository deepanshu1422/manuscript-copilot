<script setup lang="ts">
import { computed } from 'vue'
import type { Verification } from '../../shared/types'

const props = defineProps<{ v: Verification }>()
const cls = computed(() => (props.v.status === 'verified' ? 'ok' : props.v.status === 'warning' ? 'warn' : 'bad'))
const label = computed(() => (props.v.status === 'verified' ? 'Verified' : props.v.status === 'warning' ? 'Inferred' : 'Rejected'))
const tip = computed(() => [
  ...props.v.evidence.map((e) => `${e.status}: "${e.quote.slice(0, 60)}${e.quote.length > 60 ? '...' : ''}"`),
  ...props.v.reasons,
  ...(props.v.judge ? [`judge: ${props.v.judge.verdict}`] : []),
].join('\n'))
</script>

<template>
  <span class="badge" :class="cls" :title="tip">{{ label }}</span>
</template>
