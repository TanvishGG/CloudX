import { useCallback, useEffect, useRef, useState } from 'react'
import { type VaultState } from '@/shared/contracts'
import { api, message } from '@/lib/api'

export function useVault() {
  const [state, setState] = useState<VaultState>()
  const [error, setError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const sequence = useRef(0)
  const load = useCallback(async () => {
    const version = ++sequence.current
    try {
      const next = await api<VaultState>('vault')
      if (version === sequence.current) {
        setState(next)
        setError('')
      }
    } catch (e) {
      if (version === sequence.current) {
        setState(undefined)
        setError(message(e))
      }
    }
  }, [])
  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('cloudx-vault')
      channel.current.onmessage = load
    }
    return () => {
      window.removeEventListener('focus', load)
      channel.current?.close()
      channel.current = null
    }
  }, [load])
  const refresh = useCallback(() => {
    channel.current?.postMessage('refresh')
    return load()
  }, [load])
  return { state, refresh, error, load }
}
