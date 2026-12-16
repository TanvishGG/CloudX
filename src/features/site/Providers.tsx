import { useState } from 'react'
import { ArrowRight, ArrowUpRight, CodeXml } from 'lucide-react'
import { presets, providerIds, type Preset } from '@/shared/contracts'
import { ProviderIcon } from '@/components/ProviderIcon'

export function Providers({ full = false }: { full?: boolean }) {
  const [id, select] = useState<Preset>('gemini')
  const item = presets[id]
  return (
    <section className={'wrap model-section reveal ' + (full ? 'full' : '')}>
      {!full && (
        <>
          <div className="overline">
            <CodeXml />
            Bring your own AI
          </div>
          <h2>Choose the model for the job.</h2>
        </>
      )}
      <div className="model-picker">
        <div>
          {providerIds.map((key) => (
            <button key={key} aria-pressed={key === id} onClick={() => select(key)}>
              <ProviderIcon id={key} />
              {presets[key].name}
            </button>
          ))}
        </div>
        <div key={id} className="model-body">
          <div>
            <h3>{id === 'custom' ? 'OpenAI-compatible' : item.name}</h3>
            <p>
              {id === 'custom'
                ? 'Use a public HTTPS API or connect through SSH to a compatible model on your server.'
                : 'Choose ' +
                  item.name +
                  ' in the agent panel, paste your ' +
                  item.company +
                  ' API key and select a model. CloudX fills in the endpoint and uses the ' +
                  item.protocol +
                  ' API.'}
            </p>
            {item.keys ? (
              <a className="textlink" target="_blank" rel="noreferrer" href={item.keys}>
                Get an API key
                <ArrowUpRight />
              </a>
            ) : (
              <a href="/docs#section-5" className="textlink">
                Read setup guide
                <ArrowRight />
              </a>
            )}
          </div>
          <div className="model-details">
            <small>API base</small>
            <code>{item.base || 'Your endpoint URL'}</code>
            <small>{id === 'custom' ? 'Protocol' : 'Suggested model'}</small>
            <code>{item.models[0] ?? item.protocol}</code>
          </div>
        </div>
      </div>
      {full && (
        <p>
          Your provider controls availability and billing. You can enter a different model
          identifier at any time. CloudX contacts your provider when you send your first task.
        </p>
      )}
    </section>
  )
}
