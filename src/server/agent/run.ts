import {
  nextAction,
  type Plan,
  type Mode,
  type Document,
  type Change,
  type proposal,
} from '@/shared/contracts'
import type { z } from 'zod'
import { fail, hash } from '@/server/core'
import { type Files, inside } from '@/server/ssh/files'

export function patch(source: string, find: string, replace: string) {
  const crlf = source.includes('\r\n')
  const normalize = (s: string) => (crlf ? s.replace(/\r?\n/g, '\r\n') : s)
  const target = normalize(find)
  const idx = source.indexOf(target)
  if (!target || idx < 0 || idx !== source.lastIndexOf(target))
    return fail('Patch must match once.', 409)
  return source.slice(0, idx) + normalize(replace) + source.slice(idx + target.length)
}
export function authorize(mode: Mode, edits: number, commands: number) {
  if ((edits && mode !== 'Edit' && mode !== 'Agent') || (commands && mode !== 'Agent'))
    fail('The proposed actions exceed this mode.', 403)
}
export function safeContext(name: string, text: string) {
  inside('/', name)
  if (
    !name ||
    name.split('/').some((p) => !p || p === '.') ||
    /(^|\/)(\.env|\.git(?:\/|$)|\.ssh|\.aws|\.config|node_modules|dist\/|build\/|\.next|id_rsa|id_ed25519|credentials|\.npmrc)|\.(?:pem|key|p12|pfx)$/i.test(
      name,
    )
  )
    return false
  if (
    /-----BEGIN .*PRIVATE KEY|(?:password|secret|token|api[_-]?key)\s*[:=]\s*["']?[^\s]{6,}|(?:sk-|ghp_|AKIA)[\w-]{12,}/i.test(
      text,
    )
  )
    return false
  return !text.split(/[^A-Za-z0-9+/=_-]/).some((t) => t.length > 48 && new Set(t).size > 32)
}
export const limits = { minutes: 60, tokens: 2000000, historyBytes: 12 * 1024 * 1024 }
type Options = {
  mode: Mode
  task: string
  autoApprove: boolean
  workspace?: boolean
  web?: boolean
}
export function createPlan(id: string, options: Options): Plan {
  const { mode, task } = options
  return {
    id,
    mode,
    task,
    state: 'continue',
    rounds: [],
    changes: [],
    commands: [],
    autoApprove: mode === 'Agent' && options.autoApprove,
    workspace: mode === 'Agent' && !!options.workspace,
    web: mode === 'Agent' && !!options.web,
    activity: [],
  }
}

// The workspace grant permits ordinary new source files. Sensitive paths stay manual.
export function eligible(change: Change, selected: string[], workspace = false) {
  const { path, before, after } = change
  if (
    (!workspace && (!selected.includes(path) || change.version === null || !before)) ||
    !after.trim() ||
    after === before
  )
    return false
  if (
    !/\.(?:tsx?|jsx?|css|scss|md|txt|vue|svelte|rs|go|java|py|rb)$/i.test(path) ||
    /(^|\/)(\.|config|scripts?|hooks?|deploy|infra|migrations?|bin|etc|system|ci|ops)|(?:config|setup|settings|credential|secret|passwd|auth|token|key|password|permission|security|privilege|policy|deploy|build|install)/i.test(
      path,
    )
  )
    return false
  if (!safeContext(path, before) || !safeContext(path, after)) return false
  let start = 0,
    end = 0
  while (start < before.length && before[start] === after[start]) start++
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++
  // Escalate potentially sensitive replacements even in an ordinary source file.
  const context = after.slice(Math.max(0, start - 90), after.length - end + 90)
  if (
    /\b(sudo|chmod|chown|unlink|rmdir|exec|spawn|curl|wget|fetch|eval|deploy|drop|truncate|password|token|secret|auth|credentials|permission|ssh|shell)\b|https?:\/\//i.test(
      context,
    )
  )
    return false
  const removed = before.length - start - end,
    added = after.length - start - end
  if (workspace && change.version === null) return after.length <= 32768
  return (
    added > 0 &&
    added <= 8192 &&
    removed <= 4096 &&
    removed <= before.length * 0.6 &&
    added >= removed * 0.5
  )
}

export function stopPlan(
  plan: Plan,
  state: 'blocked' | 'limit' | 'stopped' | 'failed',
  notice: string,
) {
  plan.state = state
  plan.notice = notice
  for (const item of [...plan.changes, ...plan.commands])
    if (item.status === 'pending') item.status = 'rejected'
  return plan
}
export function advance(plan: Plan) {
  if (nextAction(plan)) plan.state = 'review'
  else if (plan.mode !== 'Agent') plan.state = 'completed'
  else if ((plan.usage ?? 0) >= limits.tokens) {
    stopPlan(plan, 'limit', 'Task budget reached before the agent confirmed completion.')
  } else plan.state = 'continue'
}
// Send only recognized line/column positions for selected files, never log text.
export function locations(output: string, paths: string[]) {
  const found: { path: string; line: number; column: number }[] = []
  for (const row of output.split('\n')) {
    for (const path of paths) {
      const index = row.lastIndexOf(path)
      if (index < 0 || (index > 0 && !/[\s/]/.test(row[index - 1]))) continue
      const match = /^[:(](\d{1,6})[:,](\d{1,6})\b/.exec(row.slice(index + path.length))
      if (match) found.push({ path, line: Number(match[1]), column: Number(match[2]) })
      if (found.length === 8) return found
    }
  }
  return found
}
export function progress(plan: Plan) {
  return {
    round: plan.rounds.length + 1,
    workspace: plan.workspace,
    web: plan.web,
    autoApprove: plan.autoApprove,
    lastSummary: plan.rounds.at(-1)?.slice(-2000),
    checksByFile: plan.activity.filter((t) => t.type === 'check').slice(-8),
    edits: plan.changes.slice(-20).map(({ path, status, round }) => ({ path, status, round })),
    checks: plan.commands.slice(-12).map(({ command, code, status, round, locations }) => ({
      locations,
      command,
      code,
      status,
      round,
    })),
  }
}
type Proposal = z.infer<typeof proposal> & { usage?: number }
export async function addRound(
  plan: Plan,
  output: Proposal,
  docs: Document[],
  selected: string[],
  exists: (path: string) => Promise<boolean>,
) {
  if (plan.state !== 'continue') return fail('This task is not ready for a model turn.', 409)
  authorize(plan.mode, output.edits.length, output.commands.length)
  if (output.tools?.length && plan.mode !== 'Agent') return fail('Tools require Agent mode.', 403)
  const round = plan.rounds.length + 1
  plan.rounds.push(output.plan)
  if (output.usage !== undefined) plan.usage = (plan.usage ?? 0) + Math.max(0, output.usage)
  const count = output.edits.length + output.commands.length + (output.tools?.length ?? 0)
  if (
    Buffer.byteLength(JSON.stringify(plan)) > limits.historyBytes ||
    (plan.usage ?? 0) > limits.tokens
  )
    return stopPlan(plan, 'limit', 'Task budget reached. No further actions were taken.')
  if (plan.mode === 'Agent' && output.status === 'blocked')
    return stopPlan(plan, 'blocked', 'The agent needs more information to continue.')
  if (count === 0) {
    if (plan.mode !== 'Agent') plan.state = 'completed'
    else if (output.status === 'completed') {
      const latestChecks = new Map(
        plan.activity.filter((t) => t.type === 'check').map((t) => [t.target, t]),
      )
      if (
        [...latestChecks.values()].some(
          (t) => (!t.ok && t.summary.startsWith('Syntax error')) || t.summary === 'Invalid syntax',
        )
      )
        return stopPlan(
          plan,
          'blocked',
          'Resolve the remaining syntax errors before completing this task.',
        )
      if (
        plan.commands.some(
          (c) =>
            c.status === 'failed' &&
            !plan.commands.some(
              (later) =>
                later.command === c.command && later.status === 'passed' && later.round > c.round,
            ),
        )
      )
        return stopPlan(plan, 'blocked', 'A verification still fails. Review the command result.')
      plan.state = 'completed'
    } else if (
      round > 1 &&
      ![...plan.changes, ...plan.commands, ...plan.activity].some((a) => a.round === round - 1)
    ) {
      return stopPlan(
        plan,
        'blocked',
        'The agent returned no actions twice without confirming completion.',
      )
    } else advance(plan)
    return plan
  }
  const changes: Change[] = []
  for (const edit of output.edits) {
    const before = docs.find((d) => d.path === edit.path)
    if (!safeContext(edit.path, '') || changes.some((x) => x.path === edit.path))
      return fail('Forbidden or duplicate file.')
    if (!before && (edit.find || (await exists(edit.path))))
      return fail(
        plan.workspace
          ? 'Use read on existing files before editing. Create missing parent directories first.'
          : 'Open and select the existing file before requesting changes.',
      )
    const after = before ? patch(before.text, edit.find, edit.replace) : edit.replace
    if (before && before.text.length > 60000 && !plan.workspace) return fail('File too large.')
    if (
      before?.text === after ||
      plan.changes.some((c) => c.path === edit.path && (c.after === after || c.before === after))
    )
      return stopPlan(plan, 'blocked', 'Stopped a repeated or circular edit.')
    const change: Change = {
      path: edit.path,
      before: before?.text ?? '',
      after,
      round,
      version: before?.version ?? null,
      digest: hash(JSON.stringify([plan.id, round, edit, before?.version])),
      status: 'pending',
      automatic: false,
    }
    change.automatic = plan.autoApprove && eligible(change, selected, plan.workspace)
    changes.push(change)
  }
  const lastEdit = plan.changes.at(-1)?.round ?? 0
  if (
    Buffer.byteLength(JSON.stringify(changes)) + Buffer.byteLength(JSON.stringify(plan)) >
    limits.historyBytes
  )
    return stopPlan(plan, 'limit', 'Undo history reached the workspace memory limit.')
  if (
    new Set(output.commands).size !== output.commands.length ||
    (!changes.length &&
      output.commands.some((cmd) =>
        plan.commands.some((c) => c.command === cmd && c.round >= lastEdit),
      ))
  )
    return stopPlan(plan, 'blocked', 'The same check was requested again without a change.')
  plan.changes.push(...changes)
  for (const command of output.commands)
    plan.commands.push({
      command,
      round,
      status: 'pending',
      digest: hash(JSON.stringify([plan.id, round, command])),
    })
  advance(plan)
  return plan
}

export function authorizeAction(
  plan: Plan,
  paths: string[],
  op: { action: 'auto' | 'accept' | 'reject' | 'undo'; digest: string },
) {
  const undo = op.action === 'undo'
  const change = plan.changes.find((x) => x.digest === op.digest)
  const cmd = plan.commands.find((x) => x.digest === op.digest)
  if (undo) {
    if (
      !change ||
      change.status !== 'applied' ||
      plan.changes.some(
        (x) => x.path === change.path && x.round > change.round && x.status === 'applied',
      )
    )
      return fail('Undo the latest change to this file first.', 409)
  } else if (plan.state !== 'review' || nextAction(plan)?.digest !== op.digest)
    return fail('Action no longer available.', 409)
  if (
    op.action === 'auto' &&
    (!plan.autoApprove || !change || !change.automatic || !eligible(change, paths, plan.workspace))
  )
    return fail('Manual approval required.', 403)

  return { change, cmd }
}

export async function writeChange(
  files: Files,
  plan: Plan,
  versions: Map<string, string>,
  change: Change,
  undo: boolean,
  automatic: boolean,
) {
  if (undo && change.created) {
    await files.manage('delete', change.path, undefined, change.version!)
    versions.delete(change.path)
  } else {
    const updated = await files.save(
      change.path,
      undo ? change.before : change.after,
      change.version,
    )
    if (!undo) change.created = change.version === null
    change.version = updated.version
    versions.set(change.path, updated.version)
    if (undo) {
      const earlier = plan.changes.findLast(
        (x) => x.path === change.path && x !== change && x.status === 'applied',
      )
      if (earlier) earlier.version = updated.version
    }
  }
  if (!undo) change.automatic = automatic
  change.status = undo ? 'undone' : 'applied'
}
