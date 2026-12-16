import { useState } from 'react'
import { ArrowUpRight, Cable } from 'lucide-react'
import { presets, providerIds, type Preset } from '@cloudx/protocol'

export function ProviderIcon({ id }: { id: Preset }) {
  if (id === 'custom') return <Cable />
  if (id === 'gemini')
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="spark" x2=".8" y2=".9">
            <stop stopColor="#f29371" />
            <stop offset=".35" stopColor="#be97ea" />
            <stop offset="1" stopColor="#569bff" />
          </linearGradient>
        </defs>
        <path fill="url(#spark)" d="M16 0Q17 15 32 16Q17 17 16 32Q15 17 0 16Q15 15 16 0" />
      </svg>
    )
  if (id === 'claude')
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        {Array.from({ length: 13 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + (i * 360) / 13 + ' 16 16)'}
            fill="#ed946f"
            d="M14 17L14 2 16.5 1 17.6 17Z"
          />
        ))}
      </svg>
    )
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 60 + ' 16 16)'}
          d="M11 19V10L19 5.4Q25.5 2.5 29 10Q30 13 28 16"
          strokeWidth="1.9"
          stroke="currentColor"
          fill="none"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}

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
        <p>Testing sends a short request without your files. Your provider may charge for it.</p>
      </section>
    </>
  )
}
