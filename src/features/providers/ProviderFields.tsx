import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { presets, providerIds, type Preset } from '@/shared/contracts'
import { ProviderIcon } from '@/components/ProviderIcon'

export function ProviderFields() {
  const [id, setId] = useState<Preset>('gemini')
  const [route, setRoute] = useState('direct')
  const current = presets[id]
  const [manual, customize] = useState(false)
  return (
    <>
      <div className="preset-choices" role="group" aria-label="AI provider">
        {providerIds.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === id}
            onClick={() => {
              if (id !== key) {
                setId(key)
                customize(false)
              }
            }}
          >
            <ProviderIcon id={key} />
            {presets[key].name}
          </button>
        ))}
      </div>
      <section key={id}>
        <input type="hidden" value={id} name="provider" />
        {id === 'custom' ? (
          <>
            <label>
              Connection
              <select name="route" value={route} onChange={(e) => setRoute(e.target.value)}>
                <option value="direct">Public HTTPS endpoint</option>
                <option value="ssh">Remote loopback through SSH</option>
              </select>
            </label>
            <label>
              OpenAI-compatible base URL
              <input
                type="url"
                required
                name="base"
                key={route}
                defaultValue={route === 'ssh' ? 'http://127.0.0.1:11434/v1' : ''}
                placeholder="https://…/v1"
              />
            </label>
          </>
        ) : (
          <input type="hidden" name="base" value={current.base} />
        )}
        {id !== 'custom' && (
          <label>
            Model
            <select
              name={manual ? undefined : 'model'}
              onChange={(e) => customize(e.currentTarget.value === '')}
              defaultValue={current.models[0]}
            >
              {current.models.map((model) => (
                <option value={model} key={model}>
                  {model}
                </option>
              ))}
              <option value="">Enter another model ID…</option>
            </select>
          </label>
        )}
        {(manual || id === 'custom') && (
          <label>
            Model ID
            <input
              required
              name="model"
              placeholder="Enter a model ID"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        )}
        {id === 'claude' && (
          <label>
            Workspace ID (organization keys only)
            <input
              name="workspaceId"
              placeholder="Optional"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        )}
        <label>
          API key{id === 'custom' ? ' (optional)' : ''}
          <input type="password" name="token" autoComplete="off" required={id !== 'custom'} />
        </label>
        {current.keys && (
          <a href={current.keys} target="_blank" rel="noreferrer">
            Get {current.name} API key <ArrowUpRight />
          </a>
        )}
        <p>CloudX contacts the provider when you send your first task.</p>
      </section>
    </>
  )
}
