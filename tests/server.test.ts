// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildServer } from '../server/index'

describe('API', () => {
  const app = buildServer()

  it('serves verified fixtures', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/bible' })
    expect(res.statusCode).toBe(200)
    expect(res.json().characters.length).toBeGreaterThan(10)
  })

  it('verifies claims against posted text', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/verify',
      payload: {
        chapters: { ch1: 'It is a truth universally acknowledged, that a single man in possession of a good fortune must be in want of a wife.' },
        claims: [{ evidence: [{ chapter: 'ch1', quote: 'a single man in possession of a good fortune' }] }, { evidence: [{ chapter: 'ch1', quote: 'every rich bachelor secretly hates marriage' }] }],
      },
    })
    expect(res.json().summary).toMatchObject({ claims: 2, verified: 1, rejected: 1 })
  })

  it('validates input', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/verify', payload: {} })
    expect(res.statusCode).toBe(400)
  })
})
