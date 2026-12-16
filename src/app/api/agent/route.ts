import { Hono } from 'hono'
import { WorkspaceReader, ToolContext } from '@/server/agent/tools'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { ai, modes, path } from '@/shared/contracts'
import { fail, hash, limit, type ContextVars } from '@/server/core'
import { rows } from '@/server/db/client'
import { retrieve } from '@/server/vault/credentials'
import { adapter } from '@/server/providers/transport'
import { type Provider } from '@/server/providers/protocols'
import { propose } from '@/server/agent/planner'
import { execute, quote } from '@/server/ssh/client'
import { getRemote, active } from '@/server/ssh/sessions'
import {
  advance,
  addRound,
  createPlan,
  stopPlan,
  limits,
  progress,
  writeChange,
  authorizeAction,
  locations,
} from '@/server/agent/run'
import { sessions, selectModel, record } from '@/server/agent/session'

const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('configure'), value: ai.optional(), saved: z.uuid().optional() }),
  z.object({
    action: z.literal('plan'),
    id: z.uuid(),
    autoApprove: z.boolean().default(false),
    workspace: z.boolean().default(false),
    web: z.boolean().default(false),
    mode: modes,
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
    const p = await profile(op.saved, op.value)
    if (session.run !== old) return fail('Task changed.', 409)
    return c.json(selectModel(session, p, op.saved))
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
      context: new ToolContext(op.paths),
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
      limit('agent:' + r.owner, 90)
      const p = await profile(session.saved, session.profile)
      if (op.action === 'plan') {
        await rows(
          'insert into cloudx.runs(owner,workspace,id,state,model) values($1,$2,$3,$4,$5)',
          [r.owner, r.dbid, plan.id, 'CREATED', p.model],
        )
        run.persisted = true
        if (plan.workspace) await record(r, run, 'WORKSPACE_ACCESS')
        if (plan.web) await record(r, run, 'PUBLIC_WEB_ACCESS')
        if (plan.autoApprove) await record(r, run, 'AUTO_APPROVE_EDITS')
      }
      checkActive()
      await record(r, run, 'ANALYZING')
      const reader = new WorkspaceReader(r.files, signal)
      const { docs, prompt } = await run.context.documents(reader, run.versions, plan.workspace)
      if (plan.workspace && !plan.rounds.length) {
        const root = await reader.list('')
        plan.activity.push({
          type: 'list',
          target: '.',
          round: 1,
          ok: true,
          summary: root.items.length + ' entries',
        })
        run.context.observations.push({ tool: { type: 'list', path: '' }, result: root })
      }
      checkActive()
      await record(r, run, 'PLANNING')
      const output = await propose(
        p.model,
        adapter(p, r, signal),
        plan.mode,
        plan.task,
        prompt,
        plan.mode === 'Agent'
          ? {
              ...progress(plan),
              observations: run.context.observations,
              correction: run.correction,
            }
          : undefined,
      )
      signal.throwIfAborted()
      try {
        await addRound(plan, output, docs, run.paths, async (path) => {
          if (!(await reader.allowed(path)))
            return fail('Path excluded by workspace settings.', 403)
          return !!(await r.files.stat(await r.files.resolve(path)))
        })
        run.correction = undefined
      } catch (e) {
        if (
          plan.mode !== 'Agent' ||
          run.correction ||
          !(e instanceof HTTPException) ||
          ![400, 409].includes(e.status)
        )
          throw e
        run.correction = e.message
        plan.rounds[plan.rounds.length - 1] += '\n\nRetrying the proposal. ' + e.message
        output.tools = []
      }
      checkActive()
      if (plan.state === 'continue' || plan.state === 'review') {
        for (const tool of output.tools ?? []) {
          checkActive()
          await record(r, run, 'TOOL_' + tool.type.toUpperCase())
          checkActive()
          const repeats = await run.context.perform(tool, plan, reader, r.files, signal)
          if (repeats >= 3) {
            stopPlan(plan, 'blocked', 'The same tool returned an unchanged result repeatedly.')
            break
          }
        }
      }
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
        if (!undo) {
          const reader = new WorkspaceReader(r.files, signal)
          if (!(await reader.allowed(change.path)))
            return fail('Path excluded by workspace settings.', 403)
          checkActive()
        }
        await writeChange(r.files, plan, run.versions, change, undo, op.action === 'auto')
        if (!undo) {
          run.context.include(change.path)
          if (plan.mode === 'Agent') run.context.verify(plan, change.path, change.after)
        }
        run.context.seen.clear()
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
        cmd.locations = locations(result.output, [...run.context.focus.keys()])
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
