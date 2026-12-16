import { useState } from 'react'
import { usePageMotion } from '@/features/site/usePageMotion'
import { ArrowRight, KeyRound, ShieldCheck, Terminal } from 'lucide-react'
import { type Account } from '@/shared/contracts'
import { Tour, Workflow } from '@/features/site/Tour'
import { policies } from '@/shared/policies'
import { ArticleView } from '@/app/(site)/legal/page'
import { pageTitles } from '@/shared/routes'
import { guides } from '@/features/site/guide'
import { Providers } from '@/features/site/Providers'
import { Faq } from '@/features/site/Faq'
import { Header, Footer } from '@/features/site/Navigation'
import { Security } from './security/page'
import { HomePage } from './page'

const pages = {
  '/workspace': {
    heading: 'Your remote workspace.',
    lead: 'Open an existing project over SSH. Edit its files, work in a shell and inspect changes from one browser tab.',
    icon: Terminal,
  },
  '/providers': {
    heading: 'Your key. Your model.',
    lead: 'Connect a model you already use. Each workspace has its own provider settings and credentials.',
    icon: KeyRound,
  },
  '/security': {
    heading: 'Know what has access.',
    lead: 'Your browser, the CloudX server and your remote machine each play a part. Here’s what crosses those boundaries.',
    icon: ShieldCheck,
  },
}
export function Site({ user, path }: { user?: Account | null; path: string }) {
  const [tour, setTour] = useState(false)
  const { paused, pause } = usePageMotion(tour)
  const action = user ? '/app' : '/signup'
  const page = pages[path as keyof typeof pages]
  return (
    <div className={'public-site ' + (path === '/' ? 'home ' : '') + (paused ? 'paused' : '')}>
      <div className="page-progress" aria-hidden />
      <a href="#main" className="skip">
        Skip to content
      </a>
      <Header path={path} user={user} />
      <div id="main" />
      {path === '/' ? (
        <HomePage
          action={action}
          user={user}
          paused={paused}
          pause={pause}
          openTour={() => setTour(true)}
        />
      ) : policies[path] ? (
        <ArticleView article={policies[path]} />
      ) : path === '/docs' ? (
        <ArticleView article={guides} legal={false} />
      ) : (
        <main>
          <section className="page-banner">
            <div className="wrap">
              <div className="overline">
                <page.icon />
                {pageTitles[path]}
              </div>
              <h1>{page.heading}</h1>
              <p>{page.lead}</p>
            </div>
          </section>
          {path === '/workspace' ? (
            <>
              <Workflow compact />
              <Faq />
            </>
          ) : path === '/providers' ? (
            <Providers full />
          ) : (
            <Security />
          )}
        </main>
      )}
      {!policies[path] && (
        <div className="wrap final-call reveal">
          <h2>Open your workspace.</h2>
          <a className="cta" href={action}>
            Start coding
            <ArrowRight />
          </a>
        </div>
      )}
      <Footer />
      {tour && <Tour paused={paused} close={() => setTour(false)} href={action} />}
    </div>
  )
}
