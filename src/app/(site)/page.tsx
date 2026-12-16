import { ArrowDown, ArrowRight, CirclePlay, Pause, Play } from 'lucide-react'
import { type Account } from '@/shared/contracts'
import { Workflow } from '@/features/site/Tour'
import { Providers } from '@/features/site/Providers'
import { Faq } from '@/features/site/Faq'

function Sky() {
  return (
    <div className="atmosphere" aria-hidden>
      {Array.from({ length: 48 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 31.73 + 4) % 99) + '%',
            top: ((i * 73.21 + 2) % 25) + 1 + '%',
            animationDelay: -i * 0.72 + 's',
            animationDuration: 2 + (i % 6) + 's',
          }}
        />
      ))}
      <span className="meteor" />
      <span className="meteor far" />
      <svg
        className="birds"
        width="140"
        height="56"
        viewBox="0 0 140 56"
        fill="none"
        stroke="#31213d"
        strokeWidth="2"
        shapeRendering="crispEdges"
      >
        {[
          [2, 19],
          [35, 7],
          [67, 26],
          [93, 16],
          [113, 30],
        ].map(([x, y], i) => (
          <g key={x} transform={'translate(' + x + ',' + y + ')'}>
            <path style={{ animationDelay: -i * 0.21 + 's' }} d="M0 0h4v2h3v2h2v-2h3V0h4" />
          </g>
        ))}
      </svg>
    </div>
  )
}
export function HomePage({
  user,
  action,
  paused,
  pause,
  openTour,
}: {
  user?: Account | null
  action: string
  paused: boolean
  pause: (v: boolean) => void
  openTour: () => void
}) {
  return (
    <main>
      <section className="hero">
        <Sky />
        <div className="wrap hero-inner">
          <div className="pitch">
            <h1>
              Your server.
              <br />
              <em>Your IDE.</em>
              <span className="cursor" aria-hidden />
            </h1>
            <p>
              Connect over SSH, edit code, and run AI agents with your own models. All in your
              browser.
            </p>
            <div className="hero-buttons">
              <a className="cta" href={action}>
                {user ? 'Open workspace' : 'Start coding'} <ArrowRight />
              </a>
              <button className="tour-button" onClick={() => openTour()}>
                <CirclePlay />
                Take a tour
              </button>
            </div>
          </div>
          <div className="horizon">
            <a href="#workflow">
              <ArrowDown /> Scroll to explore
            </a>
            <button
              type="button"
              aria-label={paused ? 'Play animation' : 'Pause animation'}
              title={paused ? 'Play animation' : 'Pause animation'}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
        </div>
      </section>
      <Workflow />
      <Providers />
      <Faq />
    </main>
  )
}
