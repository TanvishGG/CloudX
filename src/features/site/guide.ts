export const guides = {
  title: 'Getting started',
  summary:
    'You’ll need a public SSH server with SFTP access. A model account is optional. Your code and build tools stay on the server.',
  sections: [
    [
      'Create an account',
      [
        'Choose Get started, enter your name and email address, and enter the six-digit code from your inbox within ten minutes. If Google sign-in is enabled, you can also use a verified Google account. To link an existing email login, sign in first, then open Account.',
        'The login lasts up to 12 hours. Use Sign out before leaving a shared device.',
      ],
    ],
    [
      'Open a folder',
      [
        'Select Connect via SSH. Enter the hostname or public IP, SSH port and username. Use a password or paste your private key and its passphrase. Leave the folder empty to open your home directory or enter a remote path.',
        'Compare the SHA-256 fingerprint against a trusted record for your server before connecting. If a previously trusted key changes unexpectedly, disconnect and ask the server owner. CloudX rejects private, loopback and reserved destinations.',
      ],
    ],
    [
      'Edit and save',
      [
        'Choose a file in the explorer. Use Ctrl+S or Command+S to save, or enable autosave in Editor settings. Split the current tab and select another file to compare them. Use F1 for the editor command palette.',
        'CloudX edits UTF-8 text files up to 1 MiB. If a file changes elsewhere, copy your unsaved edits before reloading. The server needs the OpenSSH POSIX rename extension to replace an existing file atomically.',
      ],
    ],
    [
      'Terminals and previews',
      [
        'Open the terminal from the top bar. Use the plus button for another shell. Run project commands as you would in an SSH session. An interactive terminal may exit when the connection closes.',
        'Start an HTTP server on the SSH machine, choose Forward port and enter its port. For example, enter 5173 for a service listening on 127.0.0.1:5173. Stop closes the tunnel and leaves the remote process running.',
        'Hosted previews use a sandbox by default. It loads the forwarded service’s pages, scripts, images and styles, and supports GET requests and WebSockets. Apps that need cookies, form submissions or external resources work best with a dedicated preview domain configured by the CloudX operator.',
      ],
    ],
    [
      'Set up a model',
      [
        'In a workspace, open the agent panel and select Add model. Choose Gemini, OpenAI or Claude, enter your provider API key and pick or type a model ID. Select Use model. CloudX contacts your provider when you send a task. Your provider may charge for each request.',
        'For a compatible endpoint select Custom and enter its HTTPS API base, including the version path. For a model server on the SSH host, choose Remote loopback and use its HTTP base at 127.0.0.1.',
        'Use Files to choose up to eight saved files with at most 60,000 characters combined. Ask and Plan are read-only. Edit can propose file changes. Agent can also propose commands. Select a filename to review a patch. Only run commands you understand. Undo applies to the current run and cannot reverse command side effects.',
        'In Agent mode, keep this tab open. The model chooses its next action without a fixed turn count. With Workspace enabled it can browse, search and read files without you opening them. Web lets it read public HTTPS pages. Turn both off to work only from attached files. Multiple requests can incur charges. Pause takes effect after the current step. Stop ends the task.',
        'Auto-approve is off by default. Enable it for one task to apply routine edits. With Workspace enabled the agent can also create source files and directories. CloudX checks JavaScript, TypeScript and JSON syntax after edits. Sensitive changes and all shell commands require review. Declining an action ends the task. Use the file name to inspect a diff, then Undo to restore edits in reverse order.',
      ],
    ],
    [
      'Use the vault',
      [
        'Session-only credentials are the default. To save credentials, create a vault from the key icon before connecting. Choose a separate password with at least 12 characters. Select Save credentials and give the record a name.',
        'After unlocking, click a saved server to connect. Use the folder icon to open a different path. Choose Use next beside a saved model before connecting or Use model in the agent panel afterwards. Neither selection sends a prompt.',
        'Unlock once per login session. Manual locking and server restarts require another unlock. A vault reset permanently removes saved credentials. CloudX cannot recover the password.',
      ],
    ],
    [
      'Get help',
      [
        'Email hi@tanvish.dev with the operation, approximate time and any safe error message. Never send a password, one-time code, API key or SSH private key.',
      ],
    ],
  ] as [string, string[]][],
}
