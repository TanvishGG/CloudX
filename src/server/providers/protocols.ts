import { z } from 'zod'
import { ai } from '@/shared/contracts'
import { fail } from '@/server/core'

export type Provider = z.infer<typeof ai>
export function endpoint(profile: Provider) {
  const url = new URL(profile.base)
  if (url.search || url.hash || url.username || url.password || !url.hostname)
    return fail('Use a plain API base URL.')
  if (profile.route === 'direct' && url.protocol !== 'https:')
    return fail('Direct endpoints require HTTPS.')
  if (profile.route === 'ssh' && (url.protocol !== 'http:' || url.hostname !== '127.0.0.1'))
    return fail('Use http://127.0.0.1:port through SSH.')
  const path = {
    gemini: '/models/' + encodeURIComponent(profile.model) + ':generateContent',
    claude: '/messages',
    openai: '/responses',
    custom: '/chat/completions',
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + path[profile.provider]
  return url
}
const compatible = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().max(150000) }) })).min(1),
  usage: z.object({ total_tokens: z.number() }).optional(),
})
const outputBlock = z.object({ type: z.string(), text: z.string().optional() })
const openai = z.object({
  output: z.array(z.object({ type: z.string(), content: z.array(outputBlock).optional() })),
  usage: z.object({ total_tokens: z.number() }).optional(),
})
const claude = z.object({
  content: z.array(outputBlock),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).optional(),
})
const gemini = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(
            z.object({ text: z.string().optional(), thought: z.boolean().optional() }),
          ),
        }),
      }),
    )
    .min(1),
  usageMetadata: z.object({ totalTokenCount: z.number() }).optional(),
})
export function normalize(provider: Provider['provider'], obj: unknown) {
  let text: string, usage: number | undefined
  switch (provider) {
    case 'gemini': {
      const data = gemini.parse(obj)
      text = data.candidates[0].content.parts
        .filter((p) => !p.thought)
        .map((p) => p.text)
        .join('')
      usage = data.usageMetadata?.totalTokenCount
      break
    }
    case 'claude': {
      const data = claude.parse(obj)
      text = data.content
        .filter((p) => p.type === 'text')
        .map((p) => p.text)
        .join('')
      if (data.usage) usage = data.usage.input_tokens + data.usage.output_tokens
      break
    }
    case 'openai': {
      const data = openai.parse(obj)
      text = data.output
        .filter((p) => p.type === 'message')
        .flatMap((p) => p.content ?? [])
        .filter((p) => p.type === 'output_text')
        .map((p) => p.text)
        .join('')
      usage = data.usage?.total_tokens
      break
    }
    default: {
      const data = compatible.parse(obj)
      text = data.choices[0].message.content
      usage = data.usage?.total_tokens
    }
  }
  return { text: z.string().trim().min(1).max(150000).parse(text), usage }
}
export function wire(profile: Provider, input: string) {
  const { key, model, provider } = profile
  const messages = [{ role: 'user', content: input }]
  let body: object
  const auth: Record<string, string> = {}
  if (provider === 'gemini') {
    auth['x-goog-api-key'] = key
    body = {
      contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: { maxOutputTokens: 8192, responseMimeType: 'application/json' },
    }
  } else if (provider === 'claude') {
    auth['x-api-key'] = key
    if (profile.workspaceId) auth['anthropic-workspace-id'] = profile.workspaceId
    auth['anthropic-version'] = '2026-10-21'
    body = { model, messages, max_tokens: 8192 }
  } else {
    if (key) auth.authorization = 'Bearer ' + key
    body =
      provider === 'openai'
        ? {
            model,
            input,
            store: false,
            max_output_tokens: 8192,
            text: { format: { type: 'json_object' } },
          }
        : { model, messages, max_tokens: 4096 }
  }
  return { auth, payload: JSON.stringify(body) }
}
export type Generate = (input: string) => Promise<{ text: string; usage?: number }>
