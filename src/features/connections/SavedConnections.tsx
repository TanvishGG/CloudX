import { useState } from 'react'
import { ArrowUpRight, Check, FolderOpen, Server, Trash2, TriangleAlert } from 'lucide-react'
import { presets, type Saved } from '@/shared/contracts'
import { ProviderIcon } from '@/components/ProviderIcon'
import type { Actions } from './useConnections'

type ServerRecord = Extract<Saved, { kind: 'ssh' }>
type ModelRecord = Extract<Saved, { kind: 'ai' }>

function ServerRow({ item, actions }: { item: ServerRecord; actions: Actions }) {
  const [editing, edit] = useState(false)
  const [folder, setFolder] = useState(item.root)
  const root = editing ? folder : item.root
  return (
    <div className="server-row">
      <button
        type="button"
        className="connection"
        disabled={!!actions.busy}
        onClick={() => actions.connect(item, root)}
      >
        <span className="connection-symbol">
          <Server />
        </span>
        <span className="record">
          <strong>{item.label}</strong>
          <span>
            {item.username}@{item.host}:{item.port} · {root || 'Home directory'}
          </span>
        </span>
        <span className="row-action">
          {actions.busy === item.id ? (
            'Connecting…'
          ) : (
            <>
              Connect <ArrowUpRight />
            </>
          )}
        </span>
      </button>
      <button
        className="icon"
        type="button"
        title="Open a different folder"
        aria-label={'Change folder for ' + item.label}
        aria-expanded={editing}
        disabled={!!actions.busy}
        onClick={() => edit(!editing)}
      >
        <FolderOpen />
      </button>
      {editing && (
        <input
          autoFocus
          aria-label={'Remote folder for ' + item.label}
          placeholder="Home directory"
          value={folder}
          maxLength={2048}
          disabled={!!actions.busy}
          onChange={(e) => setFolder(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') actions.connect(item, root)
          }}
        />
      )}
    </div>
  )
}
function ModelRow({ item, actions }: { item: ModelRecord; actions: Actions }) {
  const chosen = actions.pending === item.id
  return (
    <button
      type="button"
      className="connection"
      aria-pressed={actions.attached ? undefined : chosen}
      disabled={!!actions.busy}
      onClick={() => actions.configure(item.id)}
    >
      <span className="connection-symbol">
        <ProviderIcon id={item.provider} />
      </span>
      <span className="record">
        <strong>{item.label}</strong>
        <span>
          {item.provider === 'custom' ? item.endpoint : presets[item.provider].name} · {item.model}
          {item.route === 'ssh' ? ' · via SSH' : ''}
        </span>
      </span>
      <span className="row-action">
        {actions.busy === item.id ? (
          'Selecting…'
        ) : chosen ? (
          <>
            <Check />
            Selected
          </>
        ) : actions.attached ? (
          'Use model'
        ) : (
          'Use next'
        )}
      </span>
    </button>
  )
}

export function SavedConnections({
  saved,
  actions,
  kind,
  remove,
}: {
  saved: Saved[]
  actions: Actions
  kind?: 'ssh' | 'ai'
  remove?: (item: Saved) => void
}) {
  return (
    <div className="saved-list">
      {(['ssh', 'ai', 'unavailable'] as const).map((type) => {
        const records = saved.filter((s) => s.kind === type)
        if ((kind && type !== kind) || !records.length) return null
        return (
          <div key={type} className="saved-group">
            <h3>
              {type === 'ssh'
                ? 'SSH servers'
                : type === 'ai'
                  ? 'AI providers'
                  : 'Unavailable credentials'}
            </h3>
            {records.map((item) => (
              <div className="saved-row" key={item.id}>
                {item.kind === 'ssh' ? (
                  <ServerRow actions={actions} item={item} />
                ) : item.kind === 'ai' ? (
                  <ModelRow item={item} actions={actions} />
                ) : (
                  <span>
                    <TriangleAlert /> {item.label} could not be opened.
                  </span>
                )}
                {remove && (
                  <button
                    type="button"
                    disabled={!!actions.busy}
                    className="icon"
                    title="Delete"
                    aria-label={'Delete ' + item.label}
                    onClick={() => remove(item)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
            {type === 'ai' && (
              <p>
                {actions.attached
                  ? 'Your first task will be the first request to this provider.'
                  : 'Choose a model for your next SSH connection. Selecting it sends no prompt.'}
              </p>
            )}
          </div>
        )
      })}
      {actions.error && (
        <p className="error" role="alert">
          {actions.error}
        </p>
      )}
    </div>
  )
}
