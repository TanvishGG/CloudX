import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUp,
  Square,
  Settings2,
  Sparkles,
  Paperclip,
  Pause,
  Play,
  Check,
  FileDiff,
  Terminal,
  ShieldCheck,
  RotateCcw,
  ChevronDown,
  LoaderCircle,
  X,
  CircleAlert,
  Zap,
  Bot,
  Plus,
} from 'lucide-react'
import { nextAction, type Change, type Mode, type Plan } from '@cloudx/protocol'
import type { Profile } from './Settings'
import { api, message } from './api'

const modes = {
  Ask: 'Get an answer without changing files.',
  Plan: 'Map out the work before making edits.',
  Edit: 'Review and apply a single set of edits.',
  Agent: 'Iterate on edits and checks until the task is complete.',
}
const labels = {
  continue: 'Checking progress',
  review: 'Review required',
  blocked: 'Needs input',
  limit: 'Limit reached',
  failed: 'Failed',
  stopped: 'Stopped',
  completed: 'Complete',
}
type Response = { plan: Plan; result?: { output: string; code: number | null } }
type Decision = 'accept' | 'reject' | 'undo' | 'auto'
type Decide = (action: Decision, digest: string, change?: Change) => void

function Answer({ text }: { text: string }) {
  return (
    <div className="agent-answer">
      {text
        .split('```')
        .map((block, i) =>
          i % 2 ? (
            <pre key={i}>{block.replace(/^\w*\n/, '')}</pre>
          ) : (
            <span key={i}>
              {block
                .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
                .map((part, j) =>
                  part.startsWith('**') ? (
                    <strong key={j}>{part.slice(2, -2)}</strong>
                  ) : part.startsWith('`') ? (
                    <code key={j}>{part.slice(1, -1)}</code>
                  ) : (
                    part
                  ),
                )}
            </span>
          ),
        )}
    </div>
  )
}

export function AgentThread({
  plan,
  logs,
  busy,
  review,
  decide,
}: {
  plan: Plan
  logs: Record<string, string>
  busy: boolean
  review: (c: Change) => void
  decide: Decide
}) {
  const current = nextAction(plan)
  return (
    <>
      <div className="agent-request">{plan.task}</div>
      {plan.rounds.map((text, i) => {
        const round = i + 1
        return (
          <div className="agent-turn" key={i}>
            <div className="turn-label">
              <Sparkles />
              {plan.mode}
              {plan.mode === 'Agent' && ' · Step ' + round}
            </div>
            <Answer text={text} />
            {plan.changes
              .filter((c) => c.round === round)
              .map((c) => {
                const canUndo =
                  c.status === 'applied' &&
                  !plan.changes.some(
                    (x) => x.path === c.path && x.round > round && x.status === 'applied',
                  )
                return (
                  <div className="agent-operation" key={c.digest}>
                    <button className="diff-link" onClick={() => review(c)} title="Inspect changes">
                      <FileDiff />
                      {c.path}
                    </button>
                    <div className="op-status">
                      {c.status === 'applied' && <Check />}
                      {c.status === 'pending'
                        ? c === current
                          ? 'Next edit'
                          : 'Queued'
                        : c.status === 'applied' && c.automatic
                          ? 'Auto-applied'
                          : c.status}
                      {canUndo && (
                        <button
                          disabled={busy}
                          onClick={() => decide('undo', c.digest, c)}
                          title="Undo and end this run"
                        >
                          <RotateCcw />
                          Undo
                        </button>
                      )}
                    </div>
                    {current === c && (
                      <div className="op-buttons">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => decide('accept', c.digest, c)}
                        >
                          Apply edit
                        </button>
                        <button disabled={busy} onClick={() => decide('reject', c.digest, c)}>
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            {plan.commands
              .filter((c) => c.round === round)
              .map((c) => (
                <div key={c.digest} className="agent-operation">
                  <div className="op-status">
                    <Terminal />
                    {c.status === 'pending'
                      ? c === current
                        ? 'Run on server'
                        : 'Queued'
                      : c.status === 'rejected'
                        ? 'Skipped'
                        : 'Exit ' + (c.code ?? 'unknown')}
                  </div>
                  <pre>{c.command}</pre>
                  {logs[c.digest] && (
                    <details>
                      <summary>Command output</summary>
                      <pre>{logs[c.digest]}</pre>
                    </details>
                  )}
                  {c === current && (
                    <>
                      <p>Uses your SSH permissions. Command effects cannot be undone.</p>
                      <div className="op-buttons">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => decide('accept', c.digest)}
                        >
                          Run command
                        </button>
                        <button disabled={busy} onClick={() => decide('reject', c.digest)}>
                          Decline
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
          </div>
        )
      })}
      {plan.notice && (
        <div className="agent-notice">
          <CircleAlert />
          {plan.notice}
        </div>
      )}
    </>
  )
}

export function Assistant({
  id,
  configure,
  models,
  profile,
  paths,
  dirty,
  review,
  reload,
}: {
  id: string
  configure: () => void
  models: ReactNode
  profile?: Profile
  paths: string[]
  dirty: (p: string) => boolean
  review: (change?: Change) => void
  reload: (path: string, deleted: boolean) => Promise<void>
}) {
  const [mode, setMode] = useState<Mode>('Agent')
  const [task, setTask] = useState(''),
    [plan, setPlan] = useState<Plan>()
  const [selected, setSelected] = useState<string[]>([]),
    [picker, setPicker] = useState(false)
  const [logs, setLogs] = useState<Record<string, string>>({})
  const [maxRounds, setMaxRounds] = useState(8),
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
      const data = await api<Response>(url, { ...body, id: requestId.current })
      setPlan(data.plan)
      review()
      if (data.result) setLogs((prev) => ({ ...prev, [String(body.digest)]: data.result!.output }))
      const updated = change && data.plan.changes.find((c) => c.digest === change.digest)
      if (updated && (updated.status === 'applied' || updated.status === 'undone'))
        await latest.current.reload(updated.path, !!updated.created && updated.status === 'undone')
    } catch (e) {
      setError(message(e))
      setPaused(true)
      if (requestId.current) {
        try {
          const snapshot = await api<Plan>(url, { action: 'status', id: requestId.current })
          setPlan(snapshot)
        } catch {
          if (body.action === 'plan') setTask(submitted.current)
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
      maxRounds,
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
      if (follow) void step('Checking progress…', { action: 'next', round: plan.rounds.length })
      else if (current && 'automatic' in current) decide('auto', current.digest, current)
    }, 350)
    return () => clearTimeout(timer)
  }, [plan, waiting, paused, error, ready])
  async function stop() {
    setStopping(true)
    setPaused(false)
    try {
      setPlan(await api<Plan>(url, { action: 'stop', id: requestId.current }))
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
  return (
    <div className="assistant">
      <header>
        <span>
          <Bot />
          Agent
        </span>
        <button title="Configure model" onClick={configure} disabled={live}>
          <Settings2 />
          <span>{profile?.model || 'Add model'}</span>
          <ChevronDown />
        </button>
      </header>
      <div ref={feed} className="result">
        {!plan && busy && (
          <>
            <div className="agent-request">{submitted.current}</div>
            <div className="agent-turn">
              <div className="turn-label">
                <Sparkles />
                {mode}
              </div>
              <div className="thinking" aria-hidden>
                <i />
                <i />
                <i />
              </div>
            </div>
          </>
        )}
        {!plan && !busy && (
          <div className="agent-intro">
            <div className="agent-star">
              <Sparkles />
            </div>
            <h2>{profile ? 'What are we building?' : 'Choose a model'}</h2>
            <p>
              {profile
                ? modes[mode]
                : 'Connect a provider to ask questions, edit files and verify your changes.'}
            </p>
            {!profile ? (
              <>
                <button className="border" onClick={configure}>
                  <Plus />
                  Add provider
                </button>
                {models}
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setMode('Ask')
                    draft('Explain how the selected files work together.')
                  }}
                >
                  Explain this code <ArrowUp />
                </button>
                <button
                  onClick={() => {
                    setMode('Plan')
                    draft('Review the selected files and outline a refactoring plan.')
                  }}
                >
                  Plan a refactor <ArrowUp />
                </button>
                <button
                  onClick={() => {
                    setMode('Agent')
                    draft('Find and fix a bug in the selected files, then verify the fix.')
                  }}
                >
                  Fix and verify <ArrowUp />
                </button>
              </>
            )}
          </div>
        )}
        {plan && (
          <AgentThread
            plan={plan}
            logs={logs}
            busy={waiting || (paused && active)}
            review={review}
            decide={decide}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {plan && !live && (
          <div className="run-summary">
            {plan.state === 'completed' ? <Check /> : <CircleAlert />}
            {labels[plan.state]}
            {plan.usage !== undefined && <span>{plan.usage.toLocaleString()} tokens</span>}
            <button onClick={() => draft(plan.task)} title="Edit and retry">
              <RotateCcw />
              Retry
            </button>
          </div>
        )}
      </div>
      {live ? (
        <div className="agent-live">
          <div role="status">
            {waiting ? <LoaderCircle className="spin" /> : paused ? <Pause /> : <Sparkles />}
            {status}
          </div>
          <div className="agent-meta">
            {plan && (
              <span>
                Step {plan.rounds.length} of {plan.maxRounds}
              </span>
            )}
            {plan?.usage !== undefined && <span>{plan.usage.toLocaleString()} tokens</span>}
            {plan?.autoApprove && <span>Auto-approve</span>}
          </div>
          <div className="agent-controls">
            {(ready || busy || paused) && (
              <button
                className="border"
                disabled={stopping}
                onClick={() => {
                  setError('')
                  setPaused(!paused)
                }}
              >
                {paused ? (
                  <>
                    <Play />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause />
                    {busy ? 'Pause after step' : 'Pause'}
                  </>
                )}
              </button>
            )}
            <button className="border" disabled={stopping} onClick={stop}>
              <Square />
              Stop
            </button>
          </div>
        </div>
      ) : (
        profile && (
          <div className="prompt">
            {hasUndo && <p>Sending a new task clears this undo history.</p>}
            <div className="agent-modes" role="group" aria-label="Agent mode">
              {(Object.keys(modes) as Mode[]).map((m) => (
                <button
                  key={m}
                  title={modes[m]}
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m)
                    setAuto(false)
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            {mode === 'Agent' && (
              <>
                <div className="agent-options">
                  <button role="switch" aria-checked={auto} onClick={() => setAuto(!auto)}>
                    <span />
                    Auto-approve
                  </button>
                  <select
                    aria-label="Maximum agent steps"
                    value={maxRounds}
                    onChange={(e) => setMaxRounds(Number(e.target.value))}
                  >
                    {[3, 8, 12, 20].map((n) => (
                      <option value={n} key={n}>
                        {n} steps
                      </option>
                    ))}
                  </select>
                </div>
                {auto && (
                  <p className="auto-note">
                    <ShieldCheck />
                    Only small edits to selected source files for this task. Review other changes
                    and all shell commands.
                  </p>
                )}
              </>
            )}
            {picker && (
              <div className="context-picker">
                <b>Open files · {files.length}/8</b>
                {!paths.length && <p>Open a file in the explorer to include it.</p>}
                {paths.map((p) => (
                  <label key={p} className="check">
                    <input
                      type="checkbox"
                      disabled={files.length >= 8 && !files.includes(p)}
                      checked={files.includes(p)}
                      onChange={(e) =>
                        setSelected(e.target.checked ? [...files, p] : files.filter((x) => x !== p))
                      }
                    />
                    {p}
                  </label>
                ))}
              </div>
            )}
            <div className="agent-composer">
              {files.length > 0 && (
                <div className="file-chips">
                  {files.map((p) => (
                    <button
                      key={p}
                      title={p}
                      aria-label={'Remove ' + p}
                      onClick={() => setSelected(files.filter((x) => x !== p))}
                    >
                      <span>{p.split('/').at(-1)}</span>
                      <X />
                    </button>
                  ))}
                </div>
              )}
              <textarea
                ref={input}
                aria-label="Task"
                rows={3}
                maxLength={8000}
                value={task}
                placeholder={mode === 'Ask' ? 'Ask about your code…' : 'Describe a task…'}
                onChange={(e) => setTask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    run()
                  }
                }}
              />
              <div>
                <button
                  aria-expanded={picker}
                  title="Choose open files"
                  onClick={() => setPicker(!picker)}
                >
                  <Paperclip />
                  Files
                </button>
                <button
                  aria-label="Send task"
                  className="primary"
                  disabled={!task.trim()}
                  onClick={run}
                >
                  <ArrowUp />
                </button>
              </div>
            </div>
            <p className="agent-endpoint">
              <Zap />
              {new URL(profile.base).host}
              {mode === 'Agent' ? ' · Multiple calls may be billed' : ''}
            </p>
          </div>
        )
      )}
    </div>
  )
}
