# Agent execution

CloudX uses Google ADK for TypeScript through a scoped BaseLlm. The server validates structured proposals and checks the selected mode independently. Ask and Plan are read-only. Edit offers one round of manual file review. Agent runs multiple rounds.

## Task lifecycle

The open workspace requests one model turn or tool action at a time. Each step checks the authenticated remote, task ID and expected round or action digest. The server keeps task inputs, versions, changes and undo history in memory. PostgreSQL stores the model name, run states, step labels and approval digests. Closing the tab stops scheduling new work. An operation already in progress may still finish. Pause waits for a step boundary. Stop aborts provider and SSH command requests where possible. It cannot reverse a command or guarantee remote process termination.

Each new turn rechecks ignored paths, secret patterns, file limits and versions. The model receives the original task, current files, a short previous summary, edit statuses, command names, exit codes and matching file positions. Raw logs stay out of follow-up prompts. A failed command must pass on a subsequent attempt before the agent can report completion. The server also requires an explicit completed response with no pending work. This is a model assessment, not a guarantee of correctness.

The default budget is eight model turns. The panel offers 3, 8, 12 or 20 turns. The server caps a run at 15 minutes and 40 proposed actions. It checks a cumulative threshold of 160,000 reported tokens after provider responses. A provider may omit usage or exceed the threshold in its last response. Turns can incur separate charges. Repeated checks without edits, circular patches, no progress, a rejected action and changed files stop the loop.

## Review and recovery

Auto-approve is off by default and resets for every task. In Agent mode it applies only to bounded replacements in eligible, explicitly selected source files. The server rechecks eligibility for each automatic request. All SSH commands, new files, configuration paths and edits outside the automatic policy need individual review. A command inherits the remote account's permissions. Filters cannot guarantee harmless edits. Use a restricted development account and maintain backups.

Review file diffs and undo changes in reverse order per file. SFTP writes check the previous version and read back the saved text. Undo checks the post-edit version. External changes invalidate stale writes. Starting a new run clears the previous undo history. Retry loads the task into the composer for review.
