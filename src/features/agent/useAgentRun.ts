import { useEffect, useRef, useState } from 'react'
import {
  agentPlan,
  agentReply,
  nextAction,
  type Change,
  type Mode,
  type Plan,
  type Profile,
} from '@/shared/contracts'
import { api, ApiError, message } from '@/lib/api'
import { type Decision } from './AgentThread'

export const labels = {
  continue: 'Checking progress',
  review: 'Review required',
  blocked: 'Needs input',
  limit: 'Limit reached',
  failed: 'Failed',
  stopped: 'Stopped',
  completed: 'Complete',
}
function readSnapshot(raw: unknown, id: string) {
  const snapshot = agentPlan.safeParse(raw)
  if (!snapshot.success || snapshot.data.id !== id)
    throw Error('Invalid agent status. Your draft is still available.')
  return snapshot.data
}
export type RunOptions = {
  id: string
  profile?: Profile
  paths: string[]
  dirty: (p: string) => boolean
  review: (change?: Change) => void
  reload: (path: string, deleted: boolean) => Promise<void>
}
export function useAgentRun({ id, profile, paths, dirty, review, reload }: RunOptions) {
  const [mode, setMode] = useState<Mode>('Agent')
  const [task, setTask] = useState(''),
    [plan, setPlan] = useState<Plan>()
  const [selected, setSelected] = useState<string[]>([]),
    [picker, setPicker] = useState(false)
  const [logs, setLogs] = useState<Record<string, string>>({})
  const [workspace, setWorkspace] = useState(true),
    [web, setWeb] = useState(true),
    [auto, setAuto] = useState(false)
  const [busy, setBusy] = useState(''),
    [paused, setPaused] = useState(false),
    [error, setError] = useState('')
  const [stopping, setStopping] = useState(false)
  const requestId = useRef('')
  const submitted = useRef('')
  const inFlight = useRef(false)
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const url = 'agent/' + id
  const active = !!plan && (plan.state === 'continue' || plan.state === 'review')
  const live = active || !!busy || stopping
  const files = paths.filter((p) => selected.includes(p))
  const current = plan && nextAction(plan)
  const follow = plan?.state === 'continue'
  const automatic = current && 'automatic' in current && current.automatic
  const ready = active && (follow || automatic)
  const hasUndo = plan?.changes.some((c) => c.status === 'applied')
  const status = stopping
    ? 'Stopping…'
    : busy || (paused ? 'Paused' : automatic ? 'Applying edit' : plan ? labels[plan.state] : '')
  const waiting = !!busy || stopping
  const latest = useRef({ dirty, reload })
  latest.current = { dirty, reload }
  useEffect(() => {
    const el = feed.current
    if (!el) return
    const next = el.querySelector('.op-buttons')
    if (error) el.scrollTop = el.scrollHeight
    else if (next) next.scrollIntoView({ block: 'nearest' })
    else if (plan) el.scrollTop = el.scrollHeight
    else el.scrollTop = 0
  }, [plan, error])
  async function step(label: string, body: Record<string, unknown>, change?: Change) {
    if (waiting || inFlight.current) return
    inFlight.current = true
    setBusy(label)
    setError('')
    try {
      if (
        body.action !== 'reject' &&
        (change ? latest.current.dirty(change.path) : files.some(latest.current.dirty))
      )
        throw Error('Save or discard unsaved edits before continuing.')
      const reply = agentReply.safeParse(await api(url, { ...body, id: requestId.current }))
      if (!reply.success || reply.data.plan.id !== requestId.current)
        throw Error(
          'CloudX returned an incompatible agent reply. Check that the server and app are up to date.',
        )
      const data = reply.data
      setPlan(data.plan)
      review()
      if (data.result) setLogs((prev) => ({ ...prev, [String(body.digest)]: data.result!.output }))
      const updated = change && data.plan.changes.find((c) => c.digest === change.digest)
      if (updated && (updated.status === 'applied' || updated.status === 'undone'))
        await latest.current.reload(updated.path, !!updated.created && updated.status === 'undone')
    } catch (e) {
      setError(message(e))
      setPaused(true)
      if (body.action === 'plan') setTask(submitted.current)
      if (requestId.current && !(e instanceof ApiError && e.status >= 400 && e.status < 500)) {
        try {
          const snapshot = await api(url, { action: 'status', id: requestId.current })
          setPlan(readSnapshot(snapshot, requestId.current))
        } catch {
          // Keep the original error and draft. A failed request may have no run to recover.
        }
      }
    } finally {
      inFlight.current = false
      setBusy('')
    }
  }
  function run() {
    if (!task.trim() || live || !profile || inFlight.current) return
    if (files.some(dirty)) {
      setError('Save selected files before sending.')
      return
    }
    requestId.current = crypto.randomUUID()
    submitted.current = task
    setPlan(undefined)
    setLogs({})
    review()
    setPaused(false)
    setPicker(false)
    void step(files.length ? 'Analyzing files…' : 'Thinking…', {
      action: 'plan',
      mode,
      task,
      paths: files,
      workspace: mode === 'Agent' && workspace,
      web: mode === 'Agent' && web,
      autoApprove: mode === 'Agent' && auto,
    })
    setAuto(false)
    setTask('')
  }
  function decide(action: Decision, digest: string, change?: Change) {
    void step(
      action === 'reject'
        ? 'Stopping…'
        : action === 'undo'
          ? 'Restoring file…'
          : change
            ? 'Applying edit…'
            : 'Running command…',
      { action, digest },
      change,
    )
  }
  useEffect(() => {
    if (!ready || paused || waiting || !plan || error) return
    // Run one authorized step at a time, leaving a checkpoint to pause or stop.
    const timer = setTimeout(() => {
      if (follow) void step('Working…', { action: 'next', round: plan.rounds.length })
      else if (current && 'automatic' in current) decide('auto', current.digest, current)
    }, 350)
    return () => clearTimeout(timer)
  }, [plan, waiting, paused, error, ready])
  async function stop() {
    setStopping(true)
    setPaused(false)
    try {
      setPlan(
        readSnapshot(await api(url, { action: 'stop', id: requestId.current }), requestId.current),
      )
      review()
    } catch (e) {
      setError(message(e))
      setPaused(true)
    } finally {
      setStopping(false)
    }
  }
  function draft(text: string) {
    setTask(text)
    input.current?.focus()
  }
  return {
    mode,
    setMode,
    plan,
    busy,
    logs,
    live,
    feed,
    submitted,
    draft,
    waiting,
    paused,
    active,
    decide,
    error,
    status,
    ready,
    stopping,
    stop,
    togglePause() {
      setError('')
      setPaused(!paused)
    },
    composer: {
      mode,
      setMode,
      task,
      setTask,
      workspace,
      setWorkspace,
      web,
      setWeb,
      auto,
      setAuto,
      files,
      setSelected,
      paths,
      picker,
      setPicker,
      hasUndo,
      input,
      run,
    },
  }
}
