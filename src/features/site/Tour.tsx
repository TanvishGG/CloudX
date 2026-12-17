import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileCode2,
  Folder,
  GitBranch,
  Laptop,
  LockKeyhole,
  Pause,
  Play,
  Server,
  Terminal,
  X,
} from 'lucide-react'

export const steps = [
  {
    title: 'Connect your server',
    detail:
      'Enter a public SSH address, sign in with your password or private key, and verify the host fingerprint. Open a folder on the remote machine.',
  },
  {
    title: 'Work on remote files',
    detail:
      'Browse a folder, edit in split tabs and save back to the server. CloudX checks for outside changes before it writes.',
  },
  {
    title: 'Run your project',
    detail:
      'Open interactive terminals and start your development server. Use Forward port to open the running app in a separate browser tab.',
  },
  {
    title: 'Bring in your model',
    detail:
      'Select the files your model needs, describe the change and compare the proposed patch. Apply edits or run a suggested command from the agent panel.',
  },
]
export function Scene({ step }: { step: number }) {
  return (
    <div aria-hidden="true" className={'scene step-' + step} key={step}>
      <div className="scene-label">
        <i />
        <i />
        <i />
        <span>
          {['SSH connection', 'Remote editor', 'Terminal & preview', 'Change review'][step]}
        </span>
      </div>
      {step === 0 ? (
        <div className="link-scene">
          <div>
            <Laptop />
            Browser
          </div>
          <span>
            <i />
          </span>
          <div>
            <LockKeyhole />
            SSH
          </div>
          <span>
            <i />
          </span>
          <div>
            <Server />
            Server
          </div>
        </div>
      ) : step === 1 ? (
        <div className="editor-scene">
          <div>
            <b>
              <Folder /> project
            </b>
            <span>
              <Folder />
              src
            </span>
            <em>
              <FileCode2 />
              app.ts
            </em>
            <span>
              <FileCode2 />
              index.ts
            </span>
          </div>
          <code>
            <span>
              <b>export const</b> site = {'{'}
            </span>
            <span>
              {' '}
              name: <em>'CloudX'</em>,
            </span>
            <span>
              {' '}
              theme: <em>'dusk'</em>,
            </span>
            <span>
              {' '}
              port: <strong>3000</strong>
            </span>
            <span>{'}'}</span>
            <span>
              <b>export default</b> site
              <i />
            </span>
          </code>
        </div>
      ) : step === 2 ? (
        <div className="preview-scene">
          <code>
            <Terminal />{' '}
            <span>
              $ npm run dev
              <i />
            </span>
            <small>127.0.0.1:3000</small>
          </code>
          <div>
            <span>
              <LockKeyhole />
              Preview
            </span>
            <img src="/skyline-thumb.webp" alt="" loading="lazy" decoding="async" />
          </div>
        </div>
      ) : (
        <div className="diff-scene">
          <div>
            <GitBranch />
            src/app.ts
          </div>
          <code>
            <span> export const site = {'{'}</span>
            <del>− theme: 'dusk',</del>
            <ins>+ theme: 'midnight',</ins>
            <span> port: 3000</span>
            <span> {'}'}</span>
          </code>
        </div>
      )}
    </div>
  )
}
export function Tour({
  close,
  href,
  paused,
}: {
  close: () => void
  href: string
  paused: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, select] = useState(0)
  const [play, toggle] = useState(
    () => !paused && !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  useEffect(() => {
    if (!play) return
    const t = setTimeout(() => (step === 3 ? toggle(false) : select(step + 1)), 6800)
    return () => clearTimeout(t)
  }, [step, play])
  function seek(i: number) {
    select(i)
    toggle(false)
  }
  return (
    <dialog
      ref={ref}
      className={'guided ' + (play ? 'playing' : '')}
      aria-label="Workspace tour"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') seek(Math.min(3, step + 1))
        if (e.key === 'ArrowLeft') seek(Math.max(0, step - 1))
      }}
    >
      <div className="tour-bar">
        <div className="overline">Workspace tour · 0{step + 1} / 04</div>
        <button
          aria-label={play ? 'Pause tour' : 'Play tour'}
          onClick={() => {
            if (!play && step === 3) select(0)
            toggle(!play)
          }}
        >
          {play ? <Pause /> : <Play />}
        </button>
        <button aria-label="Close tour" onClick={close}>
          <X />
        </button>
      </div>
      <Scene step={step} />
      <div aria-live="polite">
        <h2>{steps[step].title}</h2>
        <p>{steps[step].detail}</p>
      </div>
      <div className="tour-footer">
        <div className="tour-lines">
          {steps.map((s, i) => (
            <button key={i} aria-label={s.title} aria-pressed={step === i} onClick={() => seek(i)}>
              <i />
            </button>
          ))}
        </div>
        <button disabled={!step} aria-label="Previous step" onClick={() => seek(step - 1)}>
          <ArrowLeft />
        </button>
        {step === 3 ? (
          <a className="cta" href={href}>
            Start coding
            <ArrowUpRight />
          </a>
        ) : (
          <button className="cta" onClick={() => seek(step + 1)}>
            Next
            <ArrowRight />
          </button>
        )}
      </div>
    </dialog>
  )
}
export function Workflow({ compact = false }: { compact?: boolean }) {
  const [step, set] = useState(0)
  return (
    <section className="wrap workflow reveal" id="workflow">
      {!compact && (
        <>
          <div className="overline">
            <Terminal />
            The workspace
          </div>
          <h2>From SSH to a running project.</h2>
        </>
      )}
      <div className="workflow-grid">
        <div>
          {steps.map((s, i) => (
            <button key={i} aria-pressed={i === step} onClick={() => set(i)}>
              <span>0{i + 1}</span>
              <div>
                <strong>{s.title}</strong>
                {step === i && <p>{s.detail}</p>}
              </div>
              <ChevronRight />
            </button>
          ))}
        </div>
        <Scene step={step} />
      </div>
    </section>
  )
}
