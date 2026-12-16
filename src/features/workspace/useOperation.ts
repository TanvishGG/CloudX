import { useState } from 'react'
import { message } from '@/lib/api'
export type Attempt = (fn: () => Promise<void>) => Promise<void>
export function useOperation() {
  const [error, setError] = useState('')
  const attempt = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(message(e))
    }
  }
  return { error, setError, attempt }
}
