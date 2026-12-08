/**
 * Provider-pluggable structured-output LLM layer.
 *
 *   LLM_PROVIDER=claude-cli  (default)  headless Claude Code CLI: `claude -p --output-format json --json-schema ...`
 *   LLM_PROVIDER=anthropic              Anthropic SDK, needs ANTHROPIC_API_KEY (or an `ant auth login` profile)
 *
 * Both paths constrain the response to a JSON Schema, so callers always get
 * parsed objects back. The committed fixtures were produced with claude-cli.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const MODEL = process.env.LLM_MODEL ?? 'claude-sonnet-5-5'

export interface LLMRequest {
  system: string
  prompt: string
  schema: Record<string, unknown>
}

export interface LLMResult<T> {
  data: T
  meta: { provider: string; model: string; durationMs: number; costUsd?: number; inputTokens?: number; outputTokens?: number }
}

export interface LLMProvider {
  readonly name: string
  generate<T>(req: LLMRequest): Promise<LLMResult<T>>
}

/** Runs the logged-in Claude Code CLI with no tools, no MCP and no project settings. */
export class ClaudeCliProvider implements LLMProvider {
  readonly name = 'claude-cli'
  private cwd = mkdtempSync(join(tmpdir(), 'mc-llm-'))

  generate<T>(req: LLMRequest): Promise<LLMResult<T>> {
    const args = [
      '-p',
      '--output-format', 'json',
      '--model', MODEL,
      '--tools', '',
      '--strict-mcp-config',
      '--setting-sources', '',
      '--system-prompt', req.system,
      '--json-schema', JSON.stringify(req.schema),
    ]
    const started = Date.now()
    return new Promise((resolve, reject) => {
      const child = spawn('claude', args, { cwd: this.cwd, stdio: ['pipe', 'pipe', 'pipe'] })
      let out = ''
      let err = ''
      child.stdout.on('data', (d) => (out += d))
      child.stderr.on('data', (d) => (err += d))
      child.on('error', reject)
      child.on('close', (code) => {
        try {
          const parsed = JSON.parse(out)
          const r = Array.isArray(parsed) ? parsed.at(-1) : parsed
          if (code !== 0 || r.is_error || !r.structured_output) throw new Error(`claude exited ${code}: ${r?.result ?? err}`)
          resolve({
            data: r.structured_output as T,
            meta: {
              provider: this.name,
              model: Object.keys(r.modelUsage ?? {})[0] ?? MODEL,
              durationMs: Date.now() - started,
              costUsd: r.total_cost_usd,
              inputTokens: (r.usage?.input_tokens ?? 0) + (r.usage?.cache_creation_input_tokens ?? 0) + (r.usage?.cache_read_input_tokens ?? 0),
              outputTokens: r.usage?.output_tokens,
            },
          })
        } catch (e) {
          reject(new Error(`claude-cli failed: ${(e as Error).message}\n${err.slice(0, 500)}`))
        }
      })
      child.stdin.end(req.prompt)
    })
  }
}

/** Anthropic SDK path with native structured outputs (output_config.format = json_schema). */
export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic'

  async generate<T>(req: LLMRequest): Promise<LLMResult<T>> {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const client = new Anthropic()
    const started = Date.now()
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: 32000,
      system: req.system,
      messages: [{ role: 'user', content: req.prompt }],
      output_config: { format: { type: 'json_schema', schema: req.schema } },
    } as Parameters<typeof client.messages.stream>[0])
    const msg = await stream.finalMessage()
    if (msg.stop_reason === 'refusal') throw new Error('model refused')
    const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    return {
      data: JSON.parse(text) as T,
      meta: { provider: this.name, model: msg.model, durationMs: Date.now() - started, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens },
    }
  }
}

export function getProvider(): LLMProvider {
  return process.env.LLM_PROVIDER === 'anthropic' ? new AnthropicProvider() : new ClaudeCliProvider()
}

/** Tiny promise pool. */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return results
}
