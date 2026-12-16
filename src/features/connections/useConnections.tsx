import { useEffect, useRef, useState } from 'react'
import { type Saved, type VaultState, type Workspace } from '@/shared/contracts'
import { api, message } from '@/lib/api'
import type { Profile } from '@/shared/contracts'
import { Dialog } from '@/components/Dialog'
import { HostKey, type Trust } from '@/features/connections/HostKey'

type ServerRecord = Extract<Saved, { kind: 'ssh' }>

type Challenge = { server: ServerRecord; root: string; trust: Trust }
export function useConnections({
  vault,
  workspace,
  initialModel,
  connected,
  configured,
  refresh,
}: {
  vault?: VaultState
  workspace?: Workspace
  initialModel?: string
  connected: (w: Workspace, model?: string) => void
  configured: (profile: Profile) => void
  refresh: () => Promise<void>
}) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [challenge, setChallenge] = useState<Challenge>()
  const started = useRef(false)
  useEffect(() => {
    if (!vault?.saved.some((s) => s.id === pending)) setPending('')
    if (!vault?.saved.some((s) => s.id === challenge?.server.id)) setChallenge(undefined)
    if (!vault?.unlocked) setError('')
  }, [vault])
  async function run(id: string, fn: () => Promise<void>) {
    if (busy) return
    setBusy(id)
    setError('')
    try {
      await fn()
    } catch (e) {
      setChallenge(undefined)
      await refresh()
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  function configure(id: string) {
    if (!workspace) {
      setPending(pending === id ? '' : id)
      return
    }
    void run(id, async () => {
      configured(await api<Profile>('agent/' + workspace.id, { action: 'configure', saved: id }))
    })
  }
  useEffect(() => {
    if (initialModel && !started.current) {
      started.current = true
      configure(initialModel)
    }
  }, [initialModel])
  function finish(item: Workspace) {
    connected(item, pending || undefined)
  }
  function connect(server: ServerRecord, root: string, trust?: Trust) {
    void run(server.id, async () => {
      const result = await api<Workspace | Trust>('remote/connect', {
        saved: server.id,
        root,
        trust: trust?.fingerprint,
      })
      if ('fingerprint' in result) {
        setChallenge({ server, root, trust: result })
        return
      }
      setChallenge(undefined)
      finish(result)
    })
  }
  const verification = challenge && (
    <Dialog
      title={challenge.server.username + '@' + challenge.server.host + ':' + challenge.server.port}
      close={() => setChallenge(undefined)}
    >
      <HostKey trust={challenge.trust} />
      <button
        className="primary"
        disabled={!!busy}
        onClick={() => connect(challenge.server, challenge.root, challenge.trust)}
      >
        {busy ? 'Connecting…' : 'Trust fingerprint and connect'}
      </button>
    </Dialog>
  )
  return {
    finish,
    verification,
    actions: { connect, configure, busy, error, pending, attached: !!workspace },
  }
}

export type Actions = ReturnType<typeof useConnections>['actions']
