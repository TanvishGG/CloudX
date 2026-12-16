# Remote capabilities

Probe OS, architecture, disk, memory and command availability over SSH. Missing tools disable their enhanced features. Basic editing requires SFTP and terminals require a shell. No automatic installs, package manager changes, sudo or shell configuration edits.

Managed additions require operator-pinned artifacts by OS and architecture, digest verification before upload, explicit user consent, a private ~/.cloud-ide directory, versioned manifests, validation, atomic activation and removal confined to managed paths. Reuse only verified versions. Language servers should use framed JSON-RPC over exec channels. DAP uses separate process handles. No public listeners.
