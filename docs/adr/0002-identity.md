# 2. Account and vault separation

Accepted. Email OTP authenticates a mailbox without storing account passwords. Google uses authorization code flow with PKCE, browser state and a nonce. Bind returning identities by subject. Never silently merge an existing mailbox with a new Google subject. An unlinked user can sign in by email. Vault encryption has its own password, salt and random key independent of both login methods. The application server sees secrets during use. Recovery by platform administrators is intentionally unavailable.
