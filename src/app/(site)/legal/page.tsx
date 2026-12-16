import { ArrowUpRight } from 'lucide-react'
import { type Article, policies, contact, email } from '@/shared/policies'

export function ArticleView({ article, legal = true }: { article: Article; legal?: boolean }) {
  const linkText = (p: string) =>
    p.split(email).map((part, i) => (
      <span key={i}>
        {i > 0 && <a href={contact}>{email}</a>}
        {part}
      </span>
    ))
  return (
    <main className="wrap article">
      <div className="overline">{legal ? 'Legal  /  16 December 2026' : 'CloudX  /  Guide'}</div>
      <h1>{article.title}</h1>
      <p className="intro">{article.summary}</p>
      <div className="reading">
        <aside>
          <strong>On this page</strong>
          {article.sections.map(([heading], i) => (
            <a key={heading} href={'#section-' + (i + 1)}>
              {heading}
            </a>
          ))}
          <a className="textlink" href={contact}>
            Contact us <ArrowUpRight />
          </a>
        </aside>
        <div>
          {article.sections.map(([heading, paragraphs], i) => (
            <section key={heading} id={'section-' + (i + 1)}>
              <h2>{heading}</h2>
              {paragraphs.map((p, j) => (
                <p key={j}>{linkText(p)}</p>
              ))}
            </section>
          ))}
          {legal && (
            <div className="related">
              {Object.entries(policies)
                .filter(([, a]) => a !== article)
                .map(([href, a]) => (
                  <a key={href} href={href}>
                    {a.title}
                    <ArrowUpRight />
                  </a>
                ))}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
