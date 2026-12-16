import { BookOpen, FileLock2, Fingerprint, KeyRound, LockKeyhole, Server } from 'lucide-react'

export function Security() {
  const controls: [typeof KeyRound, string, string][] = [
    [
      Fingerprint,
      'Server identity',
      'CloudX checks the SSH host key before authentication. Compare the fingerprint on first use and verify any change with your server administrator.',
    ],
    [
      KeyRound,
      'Credential storage',
      'Credentials stay in session memory unless you choose to save them. A separate vault password protects a random master key using Argon2id. Records use AES-256-GCM. The server handles decrypted credentials during use.',
    ],
    [
      Server,
      'Network boundaries',
      'Direct connections use validated public addresses. Private addresses and platform services are restricted. Remote loopback models and previews use your SSH connection. Use a restricted development account.',
    ],
    [
      FileLock2,
      'Model context',
      'Turn off Workspace to restrict file context to attachments. CloudX checks for likely secrets and exclusions, but you should still inspect the selection. Model responses can be wrong. Review commands before running them.',
    ],
    [
      LockKeyhole,
      'Development deployment',
      'The current development database connection is unencrypted. Account and workspace metadata travel over that connection. Keep sensitive projects off this installation until verified database TLS is enabled.',
    ],
    [
      BookOpen,
      'Report a concern',
      'Contact hi@tanvish.dev with the feature, time and a description of the issue. Please omit credentials, private code and personal information.',
    ],
  ]
  return (
    <section className="wrap controls">
      {controls.map(([Icon, title, body]) => (
        <article key={title} className="reveal">
          <Icon />
          <h2>{title}</h2>
          <p>{body}</p>
        </article>
      ))}
    </section>
  )
}
