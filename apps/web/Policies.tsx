import { ArrowUpRight } from 'lucide-react'
export const email = 'hi@tanvish.dev'
export const contact = 'mailto:' + email
type Article = { title: string; summary: string; sections: [string, string[]][] }
export const policies: Record<string, Article> = {
  '/privacy': {
    title: 'Privacy Policy',
    summary:
      'This notice explains what happens to your account information, credentials and code when you use the CloudX service operated by Tanvish Reddy in Telangana, India.',
    sections: [
      [
        'Who handles your information',
        [
          'Tanvish Reddy operates this CloudX service and handles privacy requests at hi@tanvish.dev. If you use a separately hosted installation, its operator controls that installation’s data and policies.',
          'We use information to provide the workspace you request, authenticate you, protect the service, resolve support issues and meet applicable legal duties. Where consent is required, you can withdraw it by contacting us. This may prevent us from providing the feature that relies on it.',
        ],
      ],
      [
        'Accounts and access',
        [
          'We store your email address, display name, account identifier and creation time. If Google sign-in is available and you choose it, Google shares a verified email, name and account identifier. We store the identifier to recognize the linked account.',
          'For email login we send your address and a one-time code through Microsoft 365. CloudX stores a keyed digest of the code, expiry and attempt count. We keep a digest of your sign-in token and its expiry on the server.',
          'We process your IP address for rate limiting. Request records include a random identifier, response status and duration. Security events may include the account identifier, action and time.',
        ],
      ],
      [
        'Remote workspaces',
        [
          'CloudX remembers your SSH hostname, port, username, trusted host fingerprint and folder paths. Files, terminal input and output, Git results and preview traffic pass through our server while you work. CloudX does not routinely store repository copies or terminal transcripts in the application database.',
          'A remote command can read or change anything your SSH account can access. Your server and applications may keep their own logs and files. Closing CloudX does not remove them.',
        ],
      ],
      [
        'Credentials and storage',
        [
          'Session-only credentials are handled in server memory. Saving a credential is optional. Saved records contain encrypted credentials, a label, type, owner and encryption metadata. The vault password unlocks the key in server memory for the remainder of that sign-in session unless you lock it sooner.',
          'After you unlock the vault, the server decrypts saved records to show connection details such as the host, username, folder, provider and model. Saved passwords and keys stay on the server. The vault protects stored credentials but cannot protect against a compromised running server. The current development installation uses an unencrypted database connection. Account and workspace metadata may be exposed in transit. Do not use sensitive production data on that installation.',
        ],
      ],
      [
        'AI and selected code',
        [
          'AI is optional. Testing a model sends a short prompt to its endpoint. When you submit a task, CloudX sends your instructions and the saved contents and paths of files you select to your chosen provider. Agent mode can send updated contents, including files the agent creates with your approval, along with action results, command exit codes and matching source locations over several rounds. CloudX does not automatically include raw shell output. Check the selection for sensitive data first. Automatic filtering is imperfect.',
          'The provider receives your API key for authentication and applies its own retention and processing practices. We retain run metadata such as model identifier, state, action digests and timestamps. The current run’s proposed edits and undo data are kept in server memory.',
        ],
      ],
      [
        'Sharing and transfers',
        [
          'Hosting, database and email services process information to run CloudX. Google, your model provider, your SSH server and preview applications receive information when you use those features. Those services may process it outside India, depending on where they operate. We may disclose information if legally required or necessary to address a security incident.',
          'We do not sell personal information or use advertising trackers on these pages. See the Cookie Policy for browser storage.',
        ],
      ],
      [
        'Retention and deletion',
        [
          'Email codes expire in 10 minutes and login sessions in 12 hours. A scheduled cleanup removes expired records hourly while the server is running. Signing out revokes the current session. Disconnecting closes live channels and releases workspace credentials. A server restart clears in-memory workspace state and unlocked vault keys.',
          'Saved credentials remain until you replace or delete them, reset the vault or delete your account. Account, workspace, audit and run metadata have no automatic expiry today. Request account deletion by email. We may retain limited records required by law or to resolve an active dispute. Backups may persist until they rotate. Deleting a CloudX account does not delete files on your server or data a provider has already received.',
        ],
      ],
      [
        'Your choices and grievances',
        [
          'Email hi@tanvish.dev from the address on your account to request access, correction, an export, erasure, consent withdrawal, nomination of another person to exercise applicable rights or a review of a privacy concern. Describe the request without including passwords, keys or codes. We may verify your identity before acting.',
          'Tanvish Reddy is the contact for grievances. If we cannot resolve a concern, you may contact the competent data protection authority where applicable. We will publish any updates here with a new date.',
        ],
      ],
    ],
  },
  '/terms': {
    title: 'Terms of Service',
    summary:
      'These terms are between you and Tanvish Reddy, the operator of CloudX in Telangana, India. By creating an account or using CloudX, you agree to them.',
    sections: [
      [
        'Access to CloudX',
        [
          'Use CloudX only if you can enter into a binding agreement under the law that applies to you. If you use it for an organization, you must have authority to act on its behalf. Keep your sign-in email secure and report suspected unauthorized access promptly.',
          'We give you permission to use the hosted service in accordance with these terms and the Acceptable Use Policy. Public availability does not give you permission to access anyone else’s infrastructure.',
        ],
      ],
      [
        'Your servers and providers',
        [
          'You supply the server, the permissions needed to access it and any optional model account. You are responsible for costs charged by your hosting, network and AI providers and for complying with their terms.',
          'Use a restricted SSH account, verify host fingerprints and maintain independent backups. Remote commands can change files and running services, incur charges or disclose data. Closing a browser or stopping a task may leave a process running.',
        ],
      ],
      [
        'Your code and instructions',
        [
          'You retain your rights in your code and other content. You give CloudX permission to transmit, temporarily process and, where you request it, store information as needed to operate the features you use. You must have the right to share any content you submit, including with your selected AI provider.',
          'Auto-approve allows eligible edits to selected files without individual review for that task. A task can make multiple billable model calls. Review generated output before relying on it. It may be inaccurate, insecure, non-unique or subject to third-party rights. Undo is limited to eligible file edits from the current run and cannot reverse arbitrary command effects.',
        ],
      ],
      [
        'Service availability',
        [
          'CloudX is under development. Features may change, be interrupted or be discontinued. We do not promise continuous availability, data recovery, compatibility with every server or model, or error-free results. We aim to notify users of material changes where practicable.',
          'You can stop using the service at any time and request account deletion. We may restrict or suspend access to prevent harm, enforce the Acceptable Use Policy or comply with law. Contact us if you believe access was restricted in error.',
        ],
      ],
      [
        'Responsibility and applicable law',
        [
          'To the extent permitted by applicable law, CloudX is provided as available, without additional warranties. To that same extent, we exclude liability for indirect or consequential losses. These terms do not limit rights or remedies that cannot lawfully be excluded.',
          'Indian law governs these terms. Subject to mandatory protections and any right to use another forum, disputes may be brought before the competent courts in Telangana, India. Please contact Tanvish Reddy at hi@tanvish.dev so we can first try to resolve the issue directly.',
        ],
      ],
      [
        'Changes and contact',
        [
          'We will publish revised terms and their effective date here. When required, we will give notice or seek agreement before material changes take effect. The Privacy Policy explains how we handle personal information. For questions, contact hi@tanvish.dev.',
        ],
      ],
    ],
  },
  '/cookies': {
    title: 'Cookie Policy',
    summary:
      'CloudX uses browser storage for sign-in, previews and interface preferences. The public site does not include advertising or third-party analytics scripts.',
    sections: [
      [
        'Authentication',
        [
          'The cloudx session cookie is an opaque sign-in token. It lasts up to 12 hours and is removed on sign-out. A separate cloudx-oauth cookie lasts up to five minutes to verify a Google sign-in attempt and is cleared on callback. HTTPS deployments prefix these names with __Host-. Both cookies are HTTP-only.',
          'Blocking these cookies prevents sign-in or linking Google. You can read the public pages without signing in.',
        ],
      ],
      [
        'Preview origins',
        [
          'A preview uses the __Host-cloudx-preview HTTP-only session cookie on its own HTTPS host. It grants access to that preview while the tunnel and session remain active. Stop the tunnel to revoke access. The application you preview can set additional cookies on its own origin.',
        ],
      ],
      [
        'Local preferences',
        [
          'CloudX stores your light or dark theme choice under the theme key in local storage until you change it or clear browser data. The site respects your system motion preference. Passwords, private keys and API keys are not saved in local storage.',
        ],
      ],
      [
        'Managing storage',
        [
          'Sign out to revoke the current login, then use your browser’s site controls to remove stored data. Clearing browser data alone does not remove your server-side account or saved vault records. Contact Tanvish Reddy at hi@tanvish.dev with cookie questions.',
        ],
      ],
    ],
  },
  '/acceptable-use': {
    title: 'Acceptable Use Policy',
    summary:
      'CloudX is a development environment for systems you own or have permission to use. These rules apply to workspaces, terminals, previews and agent tasks.',
    sections: [
      [
        'Authorized access only',
        [
          'Connect only to servers, accounts and endpoints you are authorized to use. Do not probe unrelated systems, attempt to access another user’s data, bypass network restrictions or test credentials without permission.',
        ],
      ],
      [
        'Protect people and resources',
        [
          'Do not distribute malware, steal credentials, send spam, impersonate others, infringe rights or process data unlawfully. Do not use the service as an open proxy, public relay or means to disrupt other systems. Respect rate limits and resource quotas.',
        ],
      ],
      [
        'Responsible AI use',
        [
          'Only send data you have permission to share with the selected model. Keep passwords, keys and private customer records out of prompts. Check generated changes and commands before using them. You are responsible for actions you initiate with an agent.',
        ],
      ],
      [
        'Reports and enforcement',
        [
          'Report abuse to Tanvish Reddy at hi@tanvish.dev with relevant times and a description. Redact secrets and personal data. We may investigate, limit connections, suspend access or terminate accounts to address violations. You can request a review at the same address.',
        ],
      ],
    ],
  },
}

export function ArticleView({ article, legal = true }: { article: Article; legal?: boolean }) {
  const linkText = (p: string) =>
    p.split(email).map((part, i) => (
      <span key={i}>
        {i > 0 && <a href={contact}>{email}</a>}
        {part}
      </span>
    ))
  return (
    <main className="wrap article">
      <div className="overline">{legal ? 'Legal  /  16 December 2026' : 'CloudX  /  Guide'}</div>
      <h1>{article.title}</h1>
      <p className="intro">{article.summary}</p>
      <div className="reading">
        <aside>
          <strong>On this page</strong>
          {article.sections.map(([heading], i) => (
            <a key={heading} href={'#section-' + (i + 1)}>
              {heading}
            </a>
          ))}
          <a className="textlink" href={contact}>
            Contact us <ArrowUpRight />
          </a>
        </aside>
        <div>
          {article.sections.map(([heading, paragraphs], i) => (
            <section key={heading} id={'section-' + (i + 1)}>
              <h2>{heading}</h2>
              {paragraphs.map((p, j) => (
                <p key={j}>{linkText(p)}</p>
              ))}
            </section>
          ))}
          {legal && (
            <div className="related">
              {Object.entries(policies)
                .filter(([, a]) => a !== article)
                .map(([href, a]) => (
                  <a key={href} href={href}>
                    {a.title}
                    <ArrowUpRight />
                  </a>
                ))}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
