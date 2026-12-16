import { ChevronRight } from 'lucide-react'

const questions = [
  [
    'Do I need to install anything on my server?',
    'For basic editing and terminals, you need SSH, SFTP and a shell. There’s no CloudX daemon to install. Your project still needs its own build tools and dependencies.',
  ],
  [
    'Can I use CloudX without AI?',
    'Yes. Open a workspace, edit files, run commands and inspect Git changes without connecting a model.',
  ],
  [
    'Where does my code go?',
    'Files stay on your server. Open files and terminal traffic pass through the CloudX backend. If you use a model, the prompt and files in context go to the provider you choose. Workspace access lets Agent mode choose files.',
  ],
  [
    'Can I save my SSH key?',
    'Yes. Create a password-protected vault and choose which credentials to save. Otherwise, credentials are used only for the active connection.',
  ],
]
export function Faq() {
  return (
    <section className="wrap faq reveal">
      <h2>Common questions</h2>
      <div>
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronRight />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
