import {
  Sparkles,
  Globe,
  FolderOpen,
  Search,
  FileText,
  FolderPlus,
  Check,
  FileDiff,
  Terminal,
  ShieldCheck,
  RotateCcw,
  CircleAlert,
} from 'lucide-react'
import { nextAction, type Change, type Plan } from '@/shared/contracts'

const toolIcons = {
  list: FolderOpen,
  search: Search,
  web: Globe,
  read: FileText,
  mkdir: FolderPlus,
  check: ShieldCheck,
}
export type Decision = 'accept' | 'reject' | 'undo' | 'auto'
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
            {(plan.activity ?? [])
              .filter((tool) => tool.round === round)
              .map((tool, index) => {
                const Icon = toolIcons[tool.type]
                return (
                  <div className="agent-tool" key={index}>
                    <Icon />
                    <div>
                      <strong>
                        {tool.type} · {tool.target}
                      </strong>
                      <span>{tool.summary}</span>
                    </div>
                    {tool.ok ? <Check /> : <CircleAlert />}
                  </div>
                )
              })}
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
