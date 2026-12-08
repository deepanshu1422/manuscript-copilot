import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import EvidenceChip from '../src/components/EvidenceChip.vue'
import VerificationBadge from '../src/components/VerificationBadge.vue'
import ContinuityTab from '../src/components/ContinuityTab.vue'
import { store } from '../src/store'

describe('EvidenceChip', () => {
  beforeEach(() => {
    store.jump = null
  })

  it('jumps to the quoted passage when clicked', async () => {
    const w = mount(EvidenceChip, { props: { evidence: { chapter: 'ch3', quote: 'ten thousand a year', status: 'verified', foundIn: 'ch3' } } })
    expect(w.text()).toContain('ten thousand a year')
    await w.trigger('click')
    expect(store.chapter).toBe('ch3')
    expect(store.jump?.quote).toBe('ten thousand a year')
  })

  it('is disabled for rejected evidence', () => {
    const w = mount(EvidenceChip, { props: { evidence: { chapter: 'ch1', quote: 'invented', status: 'rejected' } } })
    expect(w.attributes('disabled')).toBeDefined()
  })
})

describe('VerificationBadge', () => {
  it('labels claim status', () => {
    const w = mount(VerificationBadge, { props: { v: { status: 'warning', reasons: ['x'], evidence: [] } } })
    expect(w.text()).toBe('Inferred')
    expect(w.classes()).toContain('warn')
  })
})

describe('ContinuityTab', () => {
  it('shows no flags on the original and the seeded flags on the seeded copy', async () => {
    store.variant = 'original'
    const w = mount(ContinuityTab)
    expect(w.text()).toContain('No contradictions found')
    store.variant = 'seeded'
    await w.vm.$nextTick()
    expect(w.findAll('.flag').length).toBeGreaterThanOrEqual(9)
    await w.find('.flag .btn').trigger('click')
    expect(store.dismissed.length).toBe(1)
  })
})

describe('book export', async () => {
  const { bookHtml } = await import('../src/export')
  it('renders a print-ready book with every chapter and the edited text', () => {
    const html = bookHtml('original', { ch1: 'My edited opening.\n\nSecond paragraph.' })
    expect(html).toContain('@page')
    expect(html).toContain('<p>My edited opening.</p>')
    expect(html.match(/class="chapter"/g)).toHaveLength(8)
  })
})
