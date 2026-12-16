import { useState, type ReactNode, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import type { VaultState, Saved } from '@/shared/contracts'
import { api, message } from '@/lib/api'

export function Vault({
  state,
  refresh,
  list,
  inline,
}: {
  state: VaultState
  refresh: () => Promise<void>
  list?: (remove: (item: Saved) => void) => ReactNode
  inline?: boolean
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function update(body: object) {
    setBusy(true)
    setError('')
    try {
      await api('vault', body)
      await refresh()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    void update({
      action: state.unlocked ? 'change' : state.created ? 'unlock' : 'create',
      password: fields.get('password'),
      next: fields.get('next') || undefined,
    })
    form.reset()
  }
  const passwordForm = (
    <form onSubmit={submit}>
      <label>
        {state.unlocked ? 'Current password' : 'Vault password'}
        <input name="password" type="password" autoComplete="off" required minLength={12} />
      </label>
      {state.unlocked && (
        <label>
          New vault password
          <input type="password" autoComplete="new-password" required minLength={12} name="next" />
        </label>
      )}
      <button disabled={busy} className="primary">
        {state.unlocked ? 'Change password' : state.created ? 'Unlock vault' : 'Create vault'}
      </button>
    </form>
  )
  if (inline)
    return (
      <div className="vault-inline">
        <p>
          {state.created
            ? 'Unlock once to see your saved SSH servers and API configurations.'
            : 'Create a vault to save SSH and API credentials. Use a separate password of at least 12 characters. Forgotten vault passwords cannot be recovered.'}
        </p>
        {passwordForm}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    )
  return (
    <>
      {state.unlocked ? (
        <>
          {list?.((item) => {
            if (confirm('Delete ' + item.label + '?'))
              void update({ action: 'delete', id: item.id })
          })}
          {!state.saved.length && (
            <p>
              No saved credentials yet. Choose “Save credentials” when connecting a server or model.
            </p>
          )}
          <button disabled={busy} className="border" onClick={() => update({ action: 'lock' })}>
            <LockKeyhole />
            Lock vault
          </button>
          <details>
            <summary>Change vault password</summary>
            {passwordForm}
          </details>
        </>
      ) : (
        <>
          <p>
            Unlock once for this sign-in session. Signing out or restarting the server locks the
            vault. Use a separate password of at least 12 characters. CloudX cannot recover a
            forgotten vault password.
          </p>
          {passwordForm}
        </>
      )}
      {state.created && (
        <button
          className="danger"
          onClick={() => {
            const confirmation = prompt(
              'All saved credentials will be permanently deleted. Type DELETE VAULT to confirm.',
            )
            if (confirmation === 'DELETE VAULT') void update({ action: 'reset', confirmation })
          }}
        >
          Reset vault
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )
}
