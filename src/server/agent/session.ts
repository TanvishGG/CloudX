import { ToolContext } from '@/server/agent/tools'
import { type Plan } from '@/shared/contracts'
import { rows } from '@/server/db/client'
import { endpoint, type Provider } from '@/server/providers/protocols'
import { type Remote } from '@/server/ssh/sessions'

export type Run = {
  plan: Plan
  controller: AbortController
  busy: boolean
  step: number
  paths: string[]
  context: ToolContext
  versions: Map<string, string>
  deadline: number
  persisted: boolean
  correction?: string
}
type ModelSelection = { profile?: Provider; saved?: string }
export const sessions = new WeakMap<Remote, ModelSelection & { run?: Run }>()
// Selection is synchronous and local. A saved model keeps only its vault reference.
export function selectModel(session: ModelSelection, profile: Provider, saved?: string) {
  const { origin } = endpoint(profile)
  session.profile = saved ? undefined : profile
  session.saved = saved
  return { model: profile.model, base: origin }
}
export async function record(r: Remote, run: Run, state: string) {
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
