# Threat model

| Adversary or failure | Control and remaining risk |
| --- | --- |
| Stolen cookie, replayed OTP or forged WebSocket | Short sessions, one-use codes, SameSite, Origin, revocation, expiry checks. Compromised mailbox still grants access. |
| Another tenant | Owner-scoped queries, isolated live maps, random handles, authenticated encryption. Exercise negative tests on all resource paths. |
| SSH impersonation | Verify SHA-256 out of band, require explicit change approval. A compromised remote remains hostile. |
| SSRF, rebinding or redirects | Validate resolved addresses, pin the socket, disallow redirects, deny internal egress independently. |
| Traversal, symlink swap or command injection | Canonicalize roots and parents, reject ambiguous paths, quote arguments and compare file hashes. SFTP cannot guarantee race-free confinement against an adversarial host. |
| Prompt injection and code exfiltration | Minimize context, require deliberate selection, validate proposals and require human approval. Secret detection is imperfect. |
| Hostile terminal, diagnostic or preview | Text rendering, isolated origins, no privileged HTML. Beware deceptive terminal escapes and browser clipboard operations. |
| Stolen backup, nonce misuse or key loss | Random salts, authenticated envelopes and no recovery key. Offline password guessing remains possible. |
| Resource depletion or compromised dependency | Bound payloads, channel counts, request duration and KDF concurrency. Review lockfile, audit advisories, run unprivileged. One worker remains a shared failure domain. |
