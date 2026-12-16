# Operations

Target one non-root process behind [Nginx](https://nginx.org/en/docs/http/websocket.html) with HTTPS, WebSocket upgrades and a wildcard preview domain on a separate site. Pass protected secrets through [Compose](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/). Keep PostgreSQL external. Separate health from database readiness. Drain connections before a restart. Reauthenticate live credentials after restart.

## Development

Use Node 22.23 or compatible Node 22 and pnpm 11.25.0. Start from the repository root. Copy .env.example to .env only for a fresh installation, set file permissions to 0600 and generate AUTH_SECRET with `openssl rand -hex 32`. Set DATABASE_URL to the supplied external PostgreSQL connection. See DATABASE.md for TLS requirements.

Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM. EMAIL_HOST, EMAIL_USER and EMAIL_PASS are accepted as aliases. The authenticated mailbox is the default sender. Port 587 requires STARTTLS and 465 uses implicit TLS. The server verifies certificates. `pnpm smtp:verify` authenticates without sending an email. Delivery still depends on the mailbox's sending permissions and recipient system.

Google sign-in requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET for a Web client. Register the exact APP_ORIGIN with `/api/auth/google/callback` appended as the redirect URI. For local development this is `http://localhost:3000/api/auth/google/callback`. Restart after configuration changes. Existing email accounts link Google from Account.

Signed-in users can connect to public SSH servers without per-host configuration. Direct model requests can use public HTTPS endpoints. Private networks and reserved service destinations remain blocked. Configure a separate wildcard site in PREVIEW_DOMAIN for browser previews. Use the base domain without the wildcard prefix. Keep TRUST_PROXY off unless a trusted proxy overwrites X-Real-IP and direct access is blocked.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm migrate
pnpm smtp:verify
pnpm dev
```

In a second terminal run `pnpm e2e` with local Chrome installed. To run the isolated OpenSSH test on Linux use `TEST_SSH=1 pnpm test`. It uses temporary keys and a loopback-only listener. No local PostgreSQL is installed. Health checks use /health for process health and /ready for database access and sign-in configuration.

## Container deployment

Set a public HTTPS APP_ORIGIN and verified PostgreSQL connection. Bind the service privately and terminate TLS using the sample in infrastructure/nginx.conf. The certificate must cover both the application host and the wildcard preview site. Keep secrets out of image builds. Use an alternate local port or stop the development instance before starting Compose.

```sh
docker compose build
docker compose run --rm cloudx node --import tsx apps/api/migrate.ts
docker compose run --rm cloudx node --import tsx apps/api/verify-mail.ts
docker compose up -d
```

Back up the external cloudx schema before migrations with the operator's PostgreSQL backup service or pg_dump in custom format. Supply secrets through a protected password file. Encrypt backups, limit retention and test pg_restore against an empty separately supplied database. Check migration hashes and row counts, then switch DATABASE_URL during a maintenance window. Invalidate restored sessions and outstanding OTPs before allowing logins. Restore configuration separately. Vault data still requires each user's password.
