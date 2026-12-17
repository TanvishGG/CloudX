# <img src="./public/mark.svg" width="38" alt=""> CloudX

CloudX is a browser IDE for projects on SSH servers. Open a remote folder, edit its files, run commands, and preview the app in your browser. Add an AI model when you want help understanding or changing the code.

**[Try CloudX at cloudx.tanvish.dev](https://cloudx.tanvish.dev)**

[When to use CloudX](#when-to-use-cloudx) · [How it works](#how-it-works) · [Features](#features) · [Local setup](#local-setup)

## When to use CloudX

| When | Why CloudX helps |
| --- | --- |
| Your project already runs on a development server. | Open the existing checkout and use the tools and dependencies installed there. |
| You need to pick up a task from another computer. | Sign in from a browser and reopen the remote project without setting up a local development environment. |
| A change needs both an edit and a test run. | Save the file, run the tests in a remote terminal, and inspect the Git diff from the same workspace. |

## How it works

Sign in with Google or an email code, then connect to a public SSH host and choose a folder. The editor and terminal run in the browser. The CloudX backend reads and writes files over SFTP and connects the terminal to a shell on the remote server. Saves, Git operations, and builds all use the same working tree.

```mermaid
flowchart LR
    Browser["Browser<br/>Editor and terminal"] <-->|HTTP and WebSocket| CloudX["CloudX backend"]
    CloudX <-->|SSH and SFTP| Server["Your server<br/>Project files and build tools"]
    CloudX -->|Prompt and selected context| Model["Optional AI provider"]
    Model -->|Replies and proposed changes| CloudX
```

## Features

### Connect your server

- **SSH workspaces.** Open a folder with an SSH password or private key. CloudX shows the server fingerprint for you to verify. Open additional workspaces to switch between projects in the same tab.
- **Saved connections and models.** Save SSH credentials and API keys in an encrypted vault. Unlock it for your login session and pick a saved server or model from the Connections screen.

### Work on remote files

- **File explorer and editor.** Browse the remote folder, open files in Monaco, and use a split view or autosave. Before overwriting a file, CloudX checks whether the version on the server changed since you opened it.
- **Git inspection.** Check branches, recent commits, and staged or unstaged changes in the workspace. Use the terminal when you need to commit or run other Git commands.

### Run your project

- **Interactive terminals.** Open several shells on the remote machine. Keep your development server running in one terminal and run tests in another.
- **Port previews.** Start an HTTP service on the remote machine's loopback interface, then use **Forward port** to open it in a separate browser tab. Local installations use isolated localhost addresses. Hosted installations use a sandbox by default. Set `PREVIEW_DOMAIN` to a separate domain with wildcard DNS and HTTPS routed to CloudX for apps that need cookies or form submissions.

### Bring in your model

- **Provider choice.** Connect Gemini, OpenAI, Claude, or an OpenAI-compatible Chat Completions endpoint. A compatible model server can also run on the SSH host. CloudX contacts the provider when you send a task.
- **Four ways to work.** Use **Ask** to understand attached files, **Plan** to outline a change, **Edit** to review a proposed patch, or **Agent** to work through a task over several steps.
- **Access and review.** Attach specific files or let Agent mode search the workspace. Enable **Web** to let the agent read public HTTPS pages. **Auto-approve** applies eligible edits for the current task. Sensitive changes and shell commands still require review.

For example, ask the agent to find where the client and server round prices differently, propose a fix, and run the checkout tests. With workspace access enabled, it can look for both calculations and use check results to decide what to do next. Keep the tab open while it works. The run can finish on its own, pause for review, or stop when it reaches a resource limit.

## Local setup

Use Node.js 22.12 or later, pnpm 11, and PostgreSQL. Opening a workspace requires a publicly reachable SSH server with SFTP.

```sh
git clone https://github.com/TanvishGG/CloudX.git
cd CloudX
pnpm install --frozen-lockfile
cp .env.example .env
```

Set `DATABASE_URL` and `AUTH_SECRET` in `.env`. Generate the secret with `openssl rand -hex 32`. For sign-in, configure the `SMTP_*` settings for email codes or set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register `http://localhost:3000/api/auth/google/callback` if you use Google.

```sh
pnpm migrate
pnpm dev
```

Sign in and choose **Connect via SSH**. [Open CloudX locally](http://localhost:3000) · [Open the hosted version](https://cloudx.tanvish.dev)
