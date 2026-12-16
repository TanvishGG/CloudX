import { expect, test } from 'vitest'
import { ai, presets, type Preset } from '../packages/protocol'
import { endpoint, wire, normalize, propose } from '../apps/api/provider'

function profile(provider: Preset) {
  const preset = presets[provider]
  return ai.parse({
    kind: 'ai',
    provider,
    base: preset.base || 'https://model.example.org/v1',
    model: preset.models[0] || 'local',
    key: provider + '-test-only',
    route: 'direct',
  })
}
test('Gemini uses generateContent, key header and excludes thought parts', () => {
  const p = profile('gemini')
  expect(endpoint(p).href).toBe(p.base + '/models/' + p.model + ':generateContent')
  const { auth, payload } = wire(p, 'hi')
  expect(auth).toEqual({ 'x-goog-api-key': p.key })
  expect(JSON.parse(payload).contents[0].parts).toEqual([{ text: 'hi' }])
  expect(
    normalize(p.provider, {
      candidates: [
        { content: { parts: [{ thought: true, text: 'internal' }, { text: 'reply' }] } },
      ],
      usageMetadata: { totalTokenCount: 16 },
    }),
  ).toEqual({ text: 'reply', usage: 16 })
})
test('OpenAI uses Responses with storage disabled and extracts output text only', () => {
  const p = profile('openai')
  expect(endpoint(p).href).toBe(p.base + '/responses')
  const { auth, payload } = wire(p, 'hi')
  expect(auth.authorization).toBe('Bearer ' + p.key)
  expect(JSON.parse(payload)).toMatchObject({ input: 'hi', model: p.model, store: false })
  expect(
    normalize(p.provider, {
      output: [
        { type: 'reasoning' },
        { type: 'message', content: [{ type: 'output_text', text: 'reply' }] },
      ],
      usage: { total_tokens: 10 },
    }),
  ).toEqual({ text: 'reply', usage: 10 })
})
test('Claude uses Messages and combines token usage', () => {
  const p = profile('claude')
  expect(endpoint(p).href).toBe(p.base + '/messages')
  const { auth, payload } = wire(p, 'hi')
  expect(auth['x-api-key']).toBe(p.key)
  expect(auth['anthropic-version']).toBeTruthy()
  expect(JSON.parse(payload).messages[0].content).toBe('hi')
  expect(
    normalize(p.provider, {
      content: [{ type: 'thinking' }, { type: 'text', text: 'reply' }],
      usage: { input_tokens: 10, output_tokens: 15 },
    }),
  ).toEqual({ text: 'reply', usage: 25 })
})
test('older custom profiles remain compatible', () => {
  const p = ai.parse({ ...profile('custom'), provider: undefined })
  expect(endpoint(p).href).toBe(p.base + '/chat/completions')
  expect(normalize(p.provider, { choices: [{ message: { content: 'reply' } }] }).text).toBe('reply')
  expect(() => endpoint({ ...p, base: 'http://example.org' })).toThrow('HTTPS')
  expect(() => endpoint({ ...p, route: 'ssh' })).toThrow('127.0.0.1')
  expect(() => endpoint({ ...p, base: 'https://user:password@example.org' })).toThrow()
})
test.each(['openai', 'claude', 'gemini'] as const)(
  'prevents credential misrouting and rejects empty output for %s',
  (provider) => {
    const p = profile(provider)
    expect(ai.safeParse({ ...p, base: 'https://other.example.org' }).success).toBe(false)
    expect(ai.safeParse({ ...p, route: 'ssh' }).success).toBe(false)
    expect(ai.safeParse({ ...p, key: '' }).success).toBe(false)
    expect(wire(p, 'hi').payload).not.toContain(p.key)
    expect(() => normalize(provider, {})).toThrow()
  },
)
test('ADK validates the structured result before returning a proposal', async () => {
  await expect(
    propose(
      'unit',
      async () => ({ text: '{"plan":"Read","edits":[],"commands":[]}', usage: 12 }),
      'Plan',
      'inspect',
      [],
    ),
  ).resolves.toMatchObject({ plan: 'Read', usage: 12 })
  await expect(
    propose('unit', async () => ({ text: '{"commands":["x"]}' }), 'Ask', 'inspect', []),
  ).rejects.toThrow()
})

test('Claude workspace header stays scoped to Claude', () => {
  const workspaceId = 'wrkspc_test'
  const request = wire({ ...profile('claude'), workspaceId }, 'hi')
  expect(request.auth['anthropic-workspace-id']).toBe(workspaceId)
  expect(
    wire({ ...profile('openai'), workspaceId }, 'hi').auth['anthropic-workspace-id'],
  ).toBeUndefined()
})
