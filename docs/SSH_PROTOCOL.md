# SSH and event protocol

Use [ssh2](https://github.com/mscdex/ssh2) hostVerifier before password or key authentication. Reject unknown keys, report SHA-256 and retry only with the explicitly verified value. Pin the resolved public address. Share channels only within a login and workspace. Open a canonical SFTP directory as root. Return path, size and version with text. Save only against the previously observed digest and modification time. Prefer sibling temporary files and POSIX rename. Concurrent external writers still have a final check-to-rename window.

HTTPS handles bounded operations. A same-origin authenticated socket multiplexes terminal events identified by version, channel and sequence. Reject invalid input, excessive streams and oversized messages. Bound output and pause producers based on [xterm flow control](https://xtermjs.org/docs/guides/flowcontrol/). Heartbeats detect dead peers. Disconnect kills interactive channels. Never replay input after a connection failure.

## Public SSH connections

Any signed-in user can request a public SSH host and port. CloudX checks all DNS answers and pins a single validated IP before dialing. It rejects private and special-use addresses, the [Azure platform virtual IP](https://learn.microsoft.com/en-us/azure/virtual-network/what-is-ip-address-168-63-129-16) and configured CloudX service endpoints on their own ports. A database server can still host SSH on another port. Connection attempts are limited to 12 per account and 60 per destination address per minute per process, including fingerprint confirmation retries. Keep independent egress filtering for infrastructure reachable via public IPs. Direct AI endpoints use the same public address checks plus verified HTTPS.
