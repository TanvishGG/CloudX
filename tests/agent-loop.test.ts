import { test, expect } from 'vitest'
import {
  createPlan,
  addRound,
  progress,
  locations,
  advance,
  stopPlan,
  limits,
  eligible,
  authorizeAction,
} from '../apps/api/agent-loop'
import { nextAction, type Plan } from '../packages/protocol'

const start = (autoApprove = true, maxRounds = 8) =>
  createPlan('run', { mode: 'Agent', task: 'repair', autoApprove, maxRounds })
const doc = { path: 'src/math.ts', text: 'export const sum = (a,b) => a - b', version: 'version1' }
const edit = { path: doc.path, find: 'a - b', replace: 'a + b' }
const empty = { plan: 'Check result', edits: [], commands: [], usage: 123 }
const request = { ...empty, edits: [edit], commands: ['npm test'] }
const round = (plan: Plan, proposal: Parameters<typeof addRound>[1]) =>
  addRound(plan, proposal, [doc], [doc.path], async () => false)
test('agent continues after applying a patch, requires verification and only completes after the final answer', async () => {
  const plan = start()
  await round(plan, request)
  expect(plan.state).toBe('review')
  const change = plan.changes[0]
  expect(change.automatic).toBe(true)
  expect(nextAction(plan)).toBe(change)
  await expect(round(plan, empty)).rejects.toThrow('not ready')
  change.status = 'applied'
  advance(plan)
  expect(nextAction(plan)).toBe(plan.commands[0])
  expect(nextAction(plan)).not.toHaveProperty('automatic')
  Object.assign(plan.commands[0], { status: 'passed', code: 0 })
  advance(plan)
  expect(plan.state).toBe('continue')
  expect(progress(plan)).toMatchObject({
    round: 2,
    edits: [{ status: 'applied' }],
    checks: [{ code: 0 }],
  })
  await round(plan, { ...empty, status: 'completed' })
  expect(plan.state).toBe('completed')
  expect(plan.usage).toBe(246)
})
test('verification failures cannot be hidden by a completion claim', async () => {
  const plan = start()
  await round(plan, { ...empty, commands: ['check', 'other'] })
  plan.commands[0].status = 'failed'
  plan.commands[1].status = 'passed'
  advance(plan)
  await round(plan, { ...empty, status: 'completed' })
  expect(plan.state).toBe('blocked')
})
test('failure, targeted correction, rerun and verified completion', async () => {
  const plan = start()
  await round(plan, { ...empty, commands: ['npm test'] })
  plan.commands[0].status = 'failed'
  advance(plan)
  await round(plan, request)
  expect(plan.commands[1].digest).not.toEqual(plan.commands[0].digest)
  plan.changes[0].status = 'applied'
  plan.commands[1].status = 'passed'
  advance(plan)
  await round(plan, { ...empty, status: 'completed' })
  expect(plan.state).toBe('completed')
})
test('auto approval cannot authorize unselected, dangerous or newly created files', async () => {
  const plan = start(false)
  await round(plan, request)
  const change = plan.changes[0]
  expect(change.automatic).toBe(false)
  expect(eligible(change, [])).toBe(false)
  for (const path of [
    '.env',
    'package.json',
    'scripts/setup.ts',
    'src/auth.ts',
    'deploy/app.js',
    'nginx.conf',
    'src/.hidden.ts',
  ])
    expect(eligible({ ...change, path }, [path])).toBe(false)
  for (const after of [
    '',
    'delete everything',
    'export const sum = fetch("https://example.org")',
    'export const token = "abc12345"',
  ])
    expect(eligible({ ...change, after }, [doc.path])).toBe(false)
  expect(eligible({ ...change, version: null }, [doc.path])).toBe(false)
  stopPlan(plan, 'stopped', 'Declined')
  expect(nextAction(plan)).toBeUndefined()
  await expect(round(plan, request)).rejects.toThrow()
})
test('round, token and duplicate action limits stop further execution', async () => {
  const plan = start(true, 1)
  await round(plan, empty)
  expect(plan.state).toBe('limit')
  expect((await round(start(), { ...request, usage: limits.tokens + 1 })).state).toBe('limit')
  const stalled = start()
  await round(stalled, empty)
  await round(stalled, empty)
  expect(stalled.state).toBe('blocked')
  const repeated = start()
  await round(repeated, { ...empty, commands: ['check'] })
  repeated.commands[0].status = 'failed'
  advance(repeated)
  await round(repeated, { ...empty, commands: ['check'] })
  expect(repeated.state).toBe('blocked')
})
test('read only and manual modes cannot enable automatic edits or commands', async () => {
  for (const mode of ['Plan', 'Ask', 'Edit'] as const) {
    const plan = createPlan('id', { mode, task: 'read', autoApprove: true, maxRounds: 8 })
    expect(plan.autoApprove).toBe(false)
    await expect(round(plan, request)).rejects.toThrow('exceed')
  }
})
test('only selected file locations get extracted from command logs', () => {
  expect(
    locations('src/main.ts(12,4): private\n.env:5:6 secret\n/src/main.ts:89:22 token', [
      'src/main.ts',
    ]),
  ).toEqual([
    { path: 'src/main.ts', line: 12, column: 4 },
    { path: 'src/main.ts', line: 89, column: 22 },
  ])
})

test('the server checks approval type, order and task scope on every action', async () => {
  const plan = start()
  await round(plan, request)
  const change = plan.changes[0]
  const editOp = { action: 'auto' as const, digest: change.digest }
  const shellOp = { action: 'auto' as const, digest: plan.commands[0].digest }
  expect(() => authorizeAction(plan, [], editOp)).toThrow('Manual approval')
  expect(() => authorizeAction(plan, [doc.path], shellOp)).toThrow('no longer available')
  expect(authorizeAction(plan, [doc.path], editOp).change).toBe(change)
  change.status = 'applied'
  expect(() => authorizeAction(plan, [doc.path], editOp)).toThrow('no longer available')
  expect(() => authorizeAction(plan, [doc.path], shellOp)).toThrow('Manual approval')
  expect(authorizeAction(plan, [doc.path], { ...shellOp, action: 'accept' }).cmd).toBe(
    plan.commands[0],
  )
})
