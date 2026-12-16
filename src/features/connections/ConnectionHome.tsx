import { type ReactNode } from 'react'
import { KeyRound, Plus } from 'lucide-react'
import { type VaultState } from '@/shared/contracts'
import { Vault } from '@/features/vault/Vault'
import type { Actions } from './useConnections'
import { SavedConnections } from './SavedConnections'

export function ConnectionHome({
  vault,
  status,
  actions,
  manage,
  home,
  refreshVault,
}: {
  vault?: VaultState
  status: ReactNode
  actions: Actions
  manage: () => void
  home: () => void
  refreshVault: () => Promise<void>
}) {
  return (
    <div className="connection-home">
      <div>
        <div className="connection-heading">
          <h1>Connections</h1>
          <button className="border" onClick={manage}>
            <KeyRound />
            {vault?.unlocked ? 'Manage vault' : 'Credential vault'}
          </button>
          <button className="primary" onClick={home}>
            <Plus />
            Connect via SSH
          </button>
        </div>
        {!vault ? (
          status
        ) : vault.unlocked ? (
          vault.saved.length ? (
            <SavedConnections saved={vault.saved} actions={actions} />
          ) : (
            <p>
              Vault unlocked. Connect via SSH and choose “Save credentials” to add your first
              server.
            </p>
          )
        ) : (
          <Vault inline state={vault} refresh={refreshVault} />
        )}
      </div>
    </div>
  )
}
