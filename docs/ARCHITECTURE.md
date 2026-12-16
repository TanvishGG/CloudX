# CloudX architecture

CloudX starts as a single-node, self-hosted TypeScript application. The browser loads static React assets from the same origin as Hono. A dedicated wildcard origin serves untrusted previews. Only the reverse proxy accepts public traffic. PostgreSQL is operator-supplied. No workspace container, remote daemon or mandatory AI account is involved.

| Boundary | Interface | Authority |
| --- | --- | --- |
| Web client | JSON over HTTPS, v1 WebSocket | Request actions and show results |
| Identity service | Start and redeem an OTP, Google callback, session lookup and logout | Issue opaque session cookies |
| Vault | Wrap, unwrap and use an owner-bound encrypted record | Temporarily handle secrets on the backend |
| Workspace manager | Attach an authenticated session to a verified host and canonical root | Own SSH, SFTP and PTY handles |
| Preview | Map a random origin and scoped cookie to one forwarding channel | Reach a specific remote loopback port |
| Agent coordinator | Run a role with a provider and scoped tool interface | Request proposals and approvals |
| Tool executor | Validate an immutable proposal, authorize and record the outcome | Operate inside the live workspace |
| Storage | Parameterized queries and versioned SQL | Metadata and encrypted records only |

The browser never receives saved secrets. Each live resource is scoped by login session plus opaque workspace handle. Durable identifiers alone confer no authority. A worker restart drops connections and decrypted material. Reconnect creates fresh channels. For horizontal scaling, route a workspace to its owning worker using leases and fencing generations. Expire leases on failure and interrupt operations with unknown outcomes. Do not replay writes automatically.

## Sources and decisions

The [Next custom server guide](https://nextjs.org/docs/app/guides/custom-server) describes the trade-off of integrating a second server. An authenticated IDE needs no SSR. [React](https://react.dev/reference/react/useEffect) with [Vite](https://vite.dev/guide/features.html#web-workers) can bundle [Monaco workers](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md) locally. [Hono's Node adapter](https://hono.dev/docs/getting-started/nodejs) and [ws](https://github.com/websockets/ws/blob/master/doc/ws.md) support one process with explicit upgrade routing. [Zod](https://zod.dev/), [pnpm](https://pnpm.io/workspaces), [Turbo](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks), [Vitest](https://vitest.dev/guide/) and [Playwright](https://playwright.dev/docs/intro) support shared contracts, builds and regression checks. See the individual protocol documents for independent trust decisions.
