import type { Account } from '@/shared/contracts'
import { api, googleLogin } from '@/lib/api'
import { type Attempt } from '@/features/workspace/useOperation'

export function AccountPanel({
  user,
  google,
  attempt,
  hasChanges,
}: {
  user: Account
  google: boolean
  attempt: Attempt
  hasChanges: boolean
}) {
  return (
    <>
      <h3>{user.name}</h3>
      <p>{user.email}</p>
      <div className="line">
        <a href="/docs" target="_blank" rel="noreferrer">
          Docs
        </a>
        <a href="/privacy" target="_blank" rel="noreferrer">
          Privacy
        </a>
        <a href="/terms" target="_blank" rel="noreferrer">
          Terms
        </a>
      </div>
      {user.linked ? (
        <p>Google account linked</p>
      ) : (
        google && (
          <button className="border" onClick={() => attempt(googleLogin)}>
            Link Google account
          </button>
        )
      )}
      <button
        className="danger"
        onClick={() => {
          if (!hasChanges || confirm('Sign out and discard unsaved edits?'))
            void attempt(async () => {
              await api('auth/logout', {})
              location.replace('/')
            })
        }}
      >
        Sign out
      </button>
    </>
  )
}
