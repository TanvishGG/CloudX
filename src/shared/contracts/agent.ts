import { z } from 'zod'
import { path } from './workspace'
export const edit = z
  .object({ path: path.min(1), find: z.string().max(32768), replace: z.string().max(65536) })
  .strict()
const offset = z.number().int().min(0).max(1200000).optional()
const tool = z.discriminatedUnion('type', [
  z.object({ type: z.literal('list'), path, offset }).strict(),
  z.object({ type: z.literal('read'), path, offset }).strict(),
  z.object({ type: z.literal('search'), path, query: z.string().trim().min(1).max(128) }).strict(),
  z.object({ type: z.literal('web'), url: z.string().url().max(1200), offset }).strict(),
  z.object({ type: z.literal('check'), path }).strict(),
  z.object({ type: z.literal('mkdir'), path }).strict(),
])
export type Tool = z.infer<typeof tool>
const activity = z.object({
  type: z.enum(['list', 'search', 'web', 'read', 'mkdir', 'check']),
  round: z.number().int().positive(),
  target: z.string(),
  summary: z.string(),
  ok: z.boolean(),
})
export type Activity = z.infer<typeof activity>
export const proposal = z
  .object({
    plan: z.string().trim().min(1).max(16000),
    tools: z.array(tool).max(5).optional(),
    status: z.enum(['working', 'completed', 'blocked']).optional(),
    edits: z.array(edit).max(8),
    commands: z.array(z.string().trim().min(1).max(2048)).max(4),
  })
  .strict()
export const modes = z.enum(['Ask', 'Plan', 'Edit', 'Agent'])
export type Mode = z.infer<typeof modes>
const change = z.object({
  round: z.number().int().positive(),
  automatic: z.boolean().default(false),
  created: z.boolean().optional(),
  path,
  before: z.string(),
  after: z.string(),
  digest: z.string(),
  version: z.string().nullable(),
  status: z.enum(['pending', 'applied', 'rejected', 'undone']),
})
export type Change = z.infer<typeof change>
const command = z.object({
  command: z.string(),
  digest: z.string(),
  round: z.number().int().positive(),
  status: z.enum(['pending', 'rejected', 'passed', 'failed']),
  locations: z.array(z.object({ path, line: z.number(), column: z.number() })).optional(),
  code: z.number().nullable().optional(),
})
export type Command = z.infer<typeof command>

// Older servers return rounds without tool activity or access flags.
// Validate every reply before rendering it or scheduling another action.
export const agentPlan = z.object({
  id: z.string(),
  task: z.string(),
  mode: modes,
  autoApprove: z.boolean().default(false),
  state: z.enum(['review', 'continue', 'completed', 'blocked', 'limit', 'stopped', 'failed']),
  notice: z.string().optional(),
  workspace: z.boolean().default(false),
  web: z.boolean().default(false),
  activity: z
    .array(activity)
    .nullish()
    .transform((items) => items ?? []),
  rounds: z.array(z.string()),
  changes: z.array(change),
  commands: z.array(command),
  usage: z.number().optional(),
})
export type Plan = z.infer<typeof agentPlan>
export const agentReply = z.object({
  plan: agentPlan,
  result: z.object({ output: z.string(), code: z.number().nullable() }).optional(),
})
export function nextAction(plan: Plan) {
  return (
    plan.changes.find((c) => c.status === 'pending') ??
    plan.commands.find((c) => c.status === 'pending')
  )
}
