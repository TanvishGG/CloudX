import { useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { type Account } from '@/shared/contracts'
import { policies, contact, email } from '@/shared/policies'

const navigation = [
  ['Workspace', '/workspace'],
  ['AI providers', '/providers'],
  ['Security', '/security'],
  ['Docs', '/docs'],
]
function Logo() {
  return (
    <a className="wordmark" href="/">
      <img src="/mark.svg" alt="" />
      CloudX
    </a>
  )
}
export function Header({ path, user }: { path: string; user?: Account | null }) {
  const [menu, show] = useState(false)
  return (
    <header
      className={'site-header wrap ' + (menu ? 'expanded' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <Logo />
      <nav aria-label="Main">
        {navigation.map(([label, href]) => (
          <a aria-current={path === href ? 'page' : undefined} href={href} key={href}>
            {label}
          </a>
        ))}
      </nav>
      <div>
        {!user && <a href="/login">Sign in</a>}
        <a className="cta" href={user ? '/app' : '/signup'}>
          {user ? 'Open IDE' : 'Get started'}
          <ArrowUpRight />
        </a>
        <button
          className="menu-btn"
          aria-expanded={menu}
          aria-label="Navigation"
          onClick={() => show(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}
export function Footer() {
  return (
    <footer className="wrap site-footer">
      <div>
        <Logo />
        <a href={contact}>{email}</a>
      </div>
      <div>
        <strong>Product</strong>
        {navigation.map(([label, href]) => (
          <a href={href} key={href}>
            {label}
          </a>
        ))}
      </div>
      <div>
        <strong>Legal</strong>
        {Object.entries(policies).map(([href, a]) => (
          <a href={href} key={href}>
            {a.title}
          </a>
        ))}
      </div>
      <div>
        <strong>Access</strong>
        <a href="/login">Sign in</a>
        <a href="/signup">Create account</a>
        <a href={contact}>
          Contact <ArrowUpRight />
        </a>
      </div>
      <small>© 2026 Tanvish Reddy · Telangana, India</small>
    </footer>
  )
}
