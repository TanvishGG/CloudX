# CloudX

A self-hosted browser IDE for SSH workspaces. Start with [deployment and local setup](docs/DEPLOYMENT.md), [architecture](docs/ARCHITECTURE.md) and [tested capabilities and limitations](docs/PROGRESS.md).

Run `pnpm dev` after configuring the external database and a sign-in method. The default address is http://localhost:3000. Email authentication uses six-digit, single-use codes valid for ten minutes. The vault requires its own password.

The public homepage is at `/`. Use `/login` or `/signup` for access and `/app` for the IDE. See the [provider guide](docs/PROVIDER_INTEGRATION.md) for native Gemini, OpenAI, Claude and compatible endpoint support. Review [security and deployment requirements](docs/SECURITY.md) before exposing the service publicly.
