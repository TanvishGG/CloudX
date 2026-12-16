import { z } from 'zod'
import { presets, type Preset } from './providers'
export * from './providers'
export const path = z
  .string()
  .max(2048)
  .refine((p) => !/[\x00-\x1f]/.test(p))
export const host = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(/^[\da-z.:-]+$/)
export const port = z.number().int().min(1).max(65535)
export const ssh = z
  .object({
    kind: z.literal('ssh'),
    host,
    port,
    root: path.optional(),
    username: z.string().min(1).max(128),
    password: z.string().max(2048).optional(),
    privateKey: z.string().max(65536).optional(),
    passphrase: z.string().max(2048).optional(),
  })
  .refine((s) => !!s.password !== !!s.privateKey)
export const ai = z
  .object({
    kind: z.literal('ai'),
    provider: z.enum(['custom', 'gemini', 'openai', 'claude']).default('custom'),
    workspaceId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{1,128}$/)
      .optional(),
    base: z.string().max(2048).url(),
    model: z.string().trim().min(1).max(200),
    key: z
      .string()
      .trim()
      .max(4096)
      .regex(/^[\x20-\x7e]*$/),
    route: z.enum(['direct', 'ssh']),
  })
  .refine(
    (p) =>
      p.provider === 'custom' ||
      (p.base === presets[p.provider].base &&
        p.route === 'direct' &&
        p.key.length > 0 &&
        (p.provider !== 'gemini' || /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p.model))),
  )
export const credential = z.union([ssh, ai])
export type Credential = z.infer<typeof credential>
export type Account = { id: string; email: string; name: string; linked: boolean }
export type AuthState = { user: Account | null; google: boolean; smtp: boolean }
export type Saved = { id: string; label: string } & (
  | { kind: 'ssh'; username: string; host: string; port: number; root: string }
  | { kind: 'ai'; provider: Preset; model: string; route: 'direct' | 'ssh'; endpoint: string }
  | { kind: 'unavailable' }
)
export type VaultState = { created: boolean; unlocked: boolean; saved: Saved[] }
export const size = {
  cols: z.number().int().min(2).max(500),
  rows: z.number().int().min(1).max(250),
}
export const frame = z.object({
  v: z.literal(1),
  id: z.uuid(),
  seq: z.number().int().positive(),
  event: z.discriminatedUnion('type', [
    z.object({ type: z.literal('open'), ...size }),
    z.object({ type: z.literal('resize'), ...size }),
    z.object({ type: z.literal('input'), data: z.string().max(16384) }),
    z.object({
      type: z.literal('ack'),
      count: z
        .number()
        .int()
        .positive()
        .max(1024 * 1024),
    }),
    z.object({ type: z.literal('close') }),
  ]),
})
export type Event = z.infer<typeof frame>['event']
export type Reply = { v: 1; id: string; seq: number; type: 'data' | 'exit' | 'error'; data: string }
export type Entry = {
  name: string
  kind: 'dir' | 'file' | 'link' | 'other'
  size: number
  mode: number
}
export type Document = { path: string; text: string; version: string }
export type Workspace = {
  id: string
  root: string
  host: string
  username: string
  capabilities: string
}
export const edit = z
  .object({ path: path.min(1), find: z.string().max(32768), replace: z.string().max(65536) })
  .strict()
export const proposal = z
  .object({
    plan: z.string().trim().min(1).max(16000),
    status: z.enum(['working', 'completed', 'blocked']).optional(),
    edits: z.array(edit).max(8),
    commands: z.array(z.string().trim().min(1).max(2048)).max(4),
  })
  .strict()
export type Mode = 'Ask' | 'Plan' | 'Edit' | 'Agent'
export type Change = {
  round: number
  automatic: boolean
  created?: boolean
  path: string
  before: string
  after: string
  digest: string
  version: string | null
  status: 'pending' | 'applied' | 'rejected' | 'undone'
}
export type Command = {
  command: string
  digest: string
  round: number
  status: 'pending' | 'rejected' | 'passed' | 'failed'
  locations?: { path: string; line: number; column: number }[]
  code?: number | null
}
export type Plan = {
  id: string
  task: string
  mode: Mode
  autoApprove: boolean
  state: 'review' | 'continue' | 'completed' | 'blocked' | 'limit' | 'stopped' | 'failed'
  notice?: string
  maxRounds: number
  rounds: string[]
  changes: Change[]
  commands: Command[]
  usage?: number
}
export function nextAction(plan: Plan) {
  return (
    plan.changes.find((c) => c.status === 'pending') ??
    plan.commands.find((c) => c.status === 'pending')
  )
}
