import { useState } from 'react'
import type { Workspace } from '@/shared/contracts'
import { useVault } from '@/features/vault/useVault'
import { WorkspaceView, type WorkspaceProps } from '@/features/workspace/WorkspaceView'
import '@/features/workspace/workspace.css'
import '@/features/connections/connections.css'
import '@/features/agent/agent.css'

export default function Workbench(props: WorkspaceProps) {
  const vaultAccess = useVault()
  const [workspaces, setWorkspaces] = useState<(Workspace & { initialModel?: string })[]>([]),
    [active, setActive] = useState('')
  return (
    <>
      {[...workspaces, ...(workspaces.length ? [] : [undefined])].map((w) => (
        <div key={w?.id ?? 'home'} hidden={!!w && active !== w.id}>
          <WorkspaceView
            {...props}
            w={w}
            vaultAccess={vaultAccess}
            workspaces={workspaces}
            select={setActive}
            connected={(item, initialModel) => {
              setWorkspaces((prev) => [...prev, { ...item, initialModel }])
              setActive(item.id)
            }}
            disconnected={() => {
              const rest = workspaces.filter((other) => other !== w)
              setWorkspaces(rest)
              setActive(rest[0]?.id ?? '')
            }}
          />
        </div>
      ))}
    </>
  )
}
