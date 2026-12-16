import { Cable } from 'lucide-react'
import { type Preset } from '@/shared/contracts'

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
