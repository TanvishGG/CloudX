import { ArrowUp, Globe, FolderOpen, Paperclip, ShieldCheck, X, Zap } from 'lucide-react'
import type { Mode, Profile } from '@/shared/contracts'
import type { useAgentRun } from './useAgentRun'

export const modes = {
  Ask: 'Get an answer without changing files.',
  Plan: 'Map out the work before making edits.',
  Edit: 'Review and apply a single set of edits.',
  Agent: 'Give the agent a goal. It can find files, read docs and check its changes.',
}
type Composer = ReturnType<typeof useAgentRun>['composer']
export function AgentComposer({ profile, composer }: { profile: Profile; composer: Composer }) {
  const {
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
  } = composer
  return (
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
            <button
              aria-label="Workspace access"
              title="Allow the agent to discover and read workspace files"
              aria-pressed={workspace}
              onClick={() => setWorkspace(!workspace)}
            >
              <FolderOpen />
              Workspace
            </button>
            <button
              aria-label="Web access"
              title="Allow requests to public HTTPS pages"
              aria-pressed={web}
              onClick={() => setWeb(!web)}
            >
              <Globe />
              Web
            </button>
          </div>
          <p className="auto-note">
            <ShieldCheck />
            <span>
              {workspace
                ? 'Workspace files may be sent to the model. '
                : 'Only attached files are shared. '}
              {web && 'Public URLs may be fetched. '}
              {auto &&
                (workspace
                  ? 'Auto-applies routine source edits and creates files. Review sensitive edits and all shell commands.'
                  : 'Auto-applies small edits to attached files. Review other changes and all shell commands.')}
            </span>
          </p>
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
          <button aria-label="Send task" className="primary" disabled={!task.trim()} onClick={run}>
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
}
