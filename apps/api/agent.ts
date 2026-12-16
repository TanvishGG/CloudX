import { Hono } from 'hono'
import ignore from 'ignore'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { ai, path, type Plan, type Document } from '@cloudx/protocol'
import { fail, hash, limit, type ContextVars } from './base'
import { rows } from './db'
import { retrieve } from './vault'
import { adapter, propose, type Provider } from './provider'
import { getRemote, type Remote, execute, quote, active } from './remote'
import {
  safeContext,
  authorize,
  advance,
  addRound,
  createPlan,
  stopPlan,
  limits,
  progress,
  writeChange,
  authorizeAction,
  locations,
} from './agent-loop'
export { patch, authorize, safeContext } from './agent-loop'

async function inspect(r: Remote, names: string[]) {
  const exclusions = ignore()
  for (const name of ['.gitignore', '.ignore', '.cloudideignore']) {
    if (await r.files.stat(await r.files.resolve(name)))
      exclusions.add((await r.files.read(name)).text)
  }
  const docs: Document[] = []
  let total = 0
  for (const name of new Set(names)) {
    if (!safeContext(name, '') || exclusions.ignores(name))
      return fail('An ignored or sensitive file was selected.', 403)
    const file = await r.files.read(name)
    total += file.text.length
    if (total > 60000 || !safeContext(name, file.text))
      return fail('Context too large or possibly sensitive.', 403)
    docs.push(file)
  }
  return docs
}
type Run = {
  plan: Plan
  controller: AbortController
  busy: boolean
  step: number
  paths: string[]
  versions: Map<string, string>
  deadline: number
  persisted: boolean
}
const sessions = new WeakMap<Remote, { profile?: Provider; saved?: string; run?: Run }>()
async function record(r: Remote, run: Run, state: string) {
  await rows('update cloudx.runs set state=$3 where owner=$1 and id=$2', [
    r.owner,
    run.plan.id,
    state,
  ])
  await rows('insert into cloudx.steps(owner,run,seq,action) values($1,$2,$3,$4)', [
    r.owner,
    run.plan.id,
    ++run.step,
    state,
  ])
}
const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('configure'), value: ai.optional(), saved: z.uuid().optional() }),
  z.object({
    action: z.literal('plan'),
    id: z.uuid(),
    autoApprove: z.boolean().default(false),
    maxRounds: z.number().int().min(1).max(limits.rounds).default(8),
    mode: z.enum(['Ask', 'Plan', 'Edit', 'Agent']),
    task: z.string().trim().min(1).max(8000),
    paths: z.array(path).max(8),
  }),
  z.object({
    action: z.enum(['accept', 'reject', 'undo', 'auto']),
    id: z.uuid(),
    digest: z.string().length(64),
  }),
  z.object({ action: z.enum(['stop', 'status']), id: z.uuid() }),
  z.object({ action: z.literal('next'), id: z.uuid(), round: z.number().int().positive() }),
])
export const agent = new Hono<ContextVars>()
agent.post('/:id', async (c) => {
  const identity = c.get('identity')
  const r = getRemote(c.req.param('id'), identity)
  const op = request.parse(await c.req.json())
  const session = sessions.get(r) ?? {}
  sessions.set(r, session)
  const old = session.run
  const profile = async (saved?: string, value?: Provider) =>
    ai.parse(saved ? await retrieve(identity, saved) : value)
  if (op.action === 'status' || op.action === 'stop') {
    if (!old || old.plan.id !== op.id) return fail('Run unavailable', 409)
    if (op.action === 'stop') {
      old.controller.abort()
      stopPlan(old.plan, 'stopped', 'Stopped. Applied edits can still be undone.')
      if (old.persisted && !old.busy) await record(r, old, 'CANCELLED')
    }
    return c.json(old.plan)
  }
  if (old?.busy) return fail('A run is in progress.', 409)
  if (op.action === 'configure') {
    if (old && ['review', 'continue'].includes(old.plan.state))
      return fail('Stop the current task before changing models.', 409)
    limit('provider:' + r.owner, 10)
    const p = await profile(op.saved, op.value)
    try {
      const result = await propose(
        p.model,
        adapter(p, r, AbortSignal.any([r.closed.signal, AbortSignal.timeout(30000)])),
        'Ask',
        'Respond with plan equal to OK. No tools.',
        [],
      )
      authorize('Ask', result.edits.length, result.commands.length)
      if (session.run !== old) return fail('Task changed.', 409)
      session.profile = op.saved ? undefined : p
      session.saved = op.saved
      return c.json({ model: p.model, base: new URL(p.base).origin })
    } catch {
      return fail('Model test failed. Check the key, model access and JSON support.')
    }
  }
  if (op.action === 'plan') {
    if (old && ['review', 'continue'].includes(old.plan.state))
      return fail('Stop the current task before starting another.', 409)
    session.run = {
      plan: createPlan(op.id, op),
      controller: new AbortController(),
      busy: false,
      step: 0,
      paths: [...new Set(op.paths)],
      versions: new Map(),
      deadline: Date.now() + limits.minutes * 60000,
      persisted: false,
    }
  }
  const run = session.run
  if (!run || run.plan.id !== op.id) return fail('Run unavailable', 409)
  const { plan, controller } = run
  const undo = op.action === 'undo'
  if (controller.signal.aborted && !undo) return fail('Run stopped', 409)
  if (op.action === 'next' && (plan.state !== 'continue' || op.round !== plan.rounds.length))
    return fail('Turn already handled.', 409)
  const { change, cmd } =
    'digest' in op ? authorizeAction(plan, run.paths, op) : { change: undefined, cmd: undefined }
  if (!undo && Date.now() >= run.deadline) {
    stopPlan(plan, 'limit', 'Task time limit reached.')
    await record(r, run, 'LIMIT')
    return c.json({ plan })
  }
  function checkActive() {
    if (!active(r)) fail('Disconnected', 403)
    if (!undo) controller.signal.throwIfAborted()
    if (!undo && Date.now() >= run!.deadline) fail('Task time limit reached.', 409)
  }
  const signal = AbortSignal.any([
    r.closed.signal,
    controller.signal,
    AbortSignal.timeout(Math.max(1, Math.min(90000, run.deadline - Date.now()))),
  ])
  run.busy = true
  try {
    let result
    if (op.action === 'plan' || op.action === 'next') {
      limit('agent:' + r.owner, 24)
      const p = await profile(session.saved, session.profile)
      if (op.action === 'plan') {
        await rows(
          'insert into cloudx.runs(owner,workspace,id,state,model) values($1,$2,$3,$4,$5)',
          [r.owner, r.dbid, plan.id, 'CREATED', p.model],
        )
        run.persisted = true
        if (plan.autoApprove) await record(r, run, 'AUTO_APPROVE_SELECTED_EDITS')
      }
      checkActive()
      await record(r, run, 'ANALYZING')
      const docs = await inspect(r, run.versions.size ? [...run.versions.keys()] : run.paths)
      for (const doc of docs) {
        if (run.versions.has(doc.path) && run.versions.get(doc.path) !== doc.version)
          return fail(
            'A selected file changed outside the agent. Review the file before starting again.',
            409,
          )
        run.versions.set(doc.path, doc.version)
      }
      checkActive()
      await record(r, run, 'PLANNING')
      const output = await propose(
        p.model,
        adapter(p, r, signal),
        plan.mode,
        plan.task,
        docs.map(({ path, text }) => ({ path, text })),
        plan.mode === 'Agent' ? progress(plan) : undefined,
      )
      signal.throwIfAborted()
      await addRound(
        plan,
        output,
        docs,
        run.paths,
        async (path) => !!(await r.files.stat(await r.files.resolve(path))),
      )
      checkActive()
    } else if ('digest' in op) {
      const digest = undo ? hash('undo' + op.digest) : op.digest
      await rows('insert into cloudx.approvals(owner,run,digest,accepted) values($1,$2,$3,$4)', [
        r.owner,
        plan.id,
        digest,
        op.action !== 'reject',
      ])
      checkActive()
      if (op.action === 'reject') {
        stopPlan(plan, 'stopped', 'Action declined. Remaining actions were skipped.')
      } else if (change) {
        await record(
          r,
          run,
          undo ? 'RESTORING' : op.action === 'auto' ? 'AUTO_APPLYING' : 'EXECUTING',
        )
        checkActive()
        await writeChange(r.files, plan, run.versions, change, undo, op.action === 'auto')
        if (undo) stopPlan(plan, 'stopped', 'Edit restored. Start a new task to continue.')
      } else if (cmd) {
        await record(r, run, 'VERIFYING')
        checkActive()
        result = await execute(
          r.client,
          'cd ' + quote(r.info.root) + ' && (\n' + cmd.command + '\n)',
          signal,
          90000,
        )
        cmd.locations = locations(result.output, run.paths)
        cmd.code = result.code
        cmd.status = result.code === 0 ? 'passed' : 'failed'
      }
      if (plan.state === 'review') advance(plan)
    }
    if (controller.signal.aborted && !undo)
      stopPlan(plan, 'stopped', 'Stopped. Review any actions already applied.')
    await record(
      r,
      run,
      plan.state === 'review' ? 'WAITING_FOR_APPROVAL' : plan.state.toUpperCase(),
    )
    return c.json({ plan, result })
  } catch (e) {
    if (controller.signal.aborted && !undo)
      stopPlan(plan, 'stopped', 'Stopped. Review any actions already applied.')
    else
      stopPlan(
        plan,
        'failed',
        e instanceof HTTPException
          ? e.message
          : 'The step failed. Check the provider, permissions and selected files.',
      )
    if (run.persisted) await record(r, run, plan.state === 'stopped' ? 'CANCELLED' : 'FAILED')
    return c.json({ plan })
  } finally {
    run.busy = false
  }
})
