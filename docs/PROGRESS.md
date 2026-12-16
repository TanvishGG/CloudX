# Progress

## Verified on 2026-12-16

- Initialized the project and protected the local environment. Verified PostgreSQL 17 access, schema privileges and two migration runs on the operator-provided database. Both reported 12 tables and one applied migration. The server declined TLS. The operator chose a scoped plaintext exception for development.
- Verified Microsoft 365 SMTP authentication over STARTTLS without sending mail. The restarted service returned ready and advertised email sign-in. No Google client credentials supplied.
- TypeScript checks and the production client build passed. Five Vitest checks passed for SMTP options, PostgreSQL transport scoping, OTP binding and vault authentication. Four Playwright checks passed covering sign-in and registration screens, anonymous access denial, origin checks and missing provider handling.
- An earlier isolated OpenSSH run verified host key rejection, SFTP read/write and conflict handling, parallel PTYs, command execution and TCP forwarding. The current standard suite skips this opt-in test. The production dependency audit reported no known advisories after overrides.

## Implemented with outstanding verification

Email OTP and Google account flows, envelope-encrypted vault, workspace connections, Monaco tabs and splits, interactive terminals, remote Git inspection, isolated HTTP preview forwarding, scoped OpenAI-compatible ADK proposals, file approvals, commands and per-file undo. The model adapter completed a local contract check. Live provider responses, real OTP delivery, Google callback, two-account isolation, full authenticated browser workflows, wildcard preview upgrades and production deployment still need end-to-end validation. No production deployment was performed.

## Remaining release gates

Require database TLS for production. Complete SSH reconnect, stronger remote resource control, advanced explorer and Git operations, HTTPS preview upstream support, streaming providers, agent recovery and tool registry, language and debug adapters, managed remote installs, operational monitoring and load tests. Deployment examples require testing on a staging VPS. The initial release acceptance criteria have not all passed.

## Public SSH access

Removed per-host SSH approval. All 23 Vitest checks passed with the isolated OpenSSH test enabled, including destination policy checks. The local server reported ready after restart. No SSH login to a user server was attempted.

## Public site, session vault and provider presets

- The public root now serves a motion-guided homepage. Workspace, provider, security, documentation, privacy, terms, cookie and acceptable-use pages are pre-rendered at build time. Sign-in, registration and IDE routes are /login, /signup and /app. The legal copy uses the supplied operator details and needs legal review before release.
- Removed per-endpoint operator lists for direct HTTPS model connections. Public-address validation, DNS pinning and service endpoint restrictions remain. User-initiated apply and run actions preserve control over remote writes and commands. Removed redundant confirmations. Unlocked vault keys now expire with the current login.
- Added Gemini, OpenAI, Claude and compatible custom protocol support. Request and response contract checks passed. No provider keys were available for live model calls.
- Final local verification passed TypeScript, production build, all 34 Vitest checks including isolated SSH, all 10 Playwright checks and the readiness endpoint. The test browser exercised the public pages and sign-in UI. It did not complete a live authenticated provider or Google login flow.
