import { type ReactNode } from 'react'

export function IconButton({
  title,
  action,
  children,
}: {
  title: string
  action: () => void
  children: ReactNode
}) {
  return (
    <button aria-label={title} title={title} className="icon" onClick={action}>
      {children}
    </button>
  )
}
