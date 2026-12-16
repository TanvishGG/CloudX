import { type ReactNode } from 'react'
import {
  ArrowUp,
  Square,
  Settings2,
  Sparkles,
  Pause,
  Play,
  Check,
  RotateCcw,
  ChevronDown,
  LoaderCircle,
  CircleAlert,
  Bot,
  Plus,
} from 'lucide-react'
import { AgentThread } from './AgentThread'
import { AgentComposer, modes } from './AgentComposer'
import { useAgentRun, labels, type RunOptions } from './useAgentRun'

type AssistantProps = RunOptions & { configure: () => void; models: ReactNode }
export function Assistant(props: AssistantProps) {
  const { profile, configure, models, review } = props
  const {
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
    togglePause,
    composer,
  } = useAgentRun(props)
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
            {error.startsWith('Session expired.') && (
              <>
                {' '}
                <a href="/login" target="_blank" rel="noreferrer">
                  Sign in
                </a>
              </>
            )}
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
            {plan && <span>Step {plan.rounds.length}</span>}
            {plan?.usage !== undefined && <span>{plan.usage.toLocaleString()} tokens</span>}
            {plan?.autoApprove && <span>Auto-approve</span>}
            {plan?.web && <span>Web</span>}
          </div>
          <div className="agent-controls">
            {(ready || busy || paused) && (
              <button className="border" disabled={stopping} onClick={togglePause}>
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
        profile && <AgentComposer profile={profile} composer={composer} />
      )}
    </div>
  )
}
