/** JSON Schemas for structured model output. Every object is closed and fully required (strict-mode compatible). */

const str = { type: 'string' }
const strArr = { type: 'array', items: str }
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})
const evidence = obj({ chapter: { type: 'string', description: 'chapter id, e.g. "ch3"' }, quote: { type: 'string', description: 'verbatim quote, 5-30 words' } })
const evidenceArr = { type: 'array', items: evidence }

export const bibleChapterSchema = obj({
  characters: {
    type: 'array',
    items: obj({
      name: str,
      aliases: strArr,
      traits: { type: 'array', items: obj({ text: str, evidence: evidenceArr }) },
      relationships: { type: 'array', items: obj({ to: str, kind: str, evidence: evidenceArr }) },
      firstMention: evidence,
    }),
  },
  places: { type: 'array', items: obj({ name: str, description: str, evidence: evidenceArr }) },
  events: { type: 'array', items: obj({ order: { type: 'integer' }, summary: str, when: str, evidence: evidenceArr }) },
})

export const storyboardSchema = obj({
  beats: { type: 'array', items: obj({ title: str, who: strArr, where: str, what: str, mood: str, evidence: evidenceArr }) },
})

export const clustersSchema = obj({
  clusters: { type: 'array', items: obj({ canonical: str, members: strArr }) },
})

export const continuitySchema = obj({
  flags: {
    type: 'array',
    items: obj({
      type: { type: 'string', enum: ['name', 'age', 'appearance', 'timeline', 'relationship', 'place', 'wealth', 'other'] },
      severity: { type: 'string', enum: ['high', 'medium', 'low'] },
      summary: str,
      evidence,
      conflictsWith: evidence,
      suggestion: str,
    }),
  },
})

export const probeSchema = obj({
  claims: { type: 'array', items: obj({ subject: str, claim: str, evidence: evidenceArr }) },
})

export const judgeSchema = obj({
  verdicts: { type: 'array', items: obj({ id: str, verdict: { type: 'string', enum: ['supported', 'partial', 'unsupported'] }, reason: str }) },
})
