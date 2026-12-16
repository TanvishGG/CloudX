# Model protocols

Each workspace owns one model selection. Select **Add model** in the agent panel after opening an SSH workspace. Pick a suggested model or enter the exact identifier from your account. Each test sends a small structured request and may incur provider charges. No project context is included in the test. No CloudX key is used.

| Preset | API | Authentication |
| --- | --- | --- |
| Gemini | [GenerateContent](https://aistudio.google.com/api-reference/generate-content) | Google AI Studio key in x-goog-api-key |
| OpenAI | [Responses](https://developers.openai.com/api/reference/resources/responses/methods/create) | Bearer key, with response storage disabled |
| Claude | [Messages](https://platform.claude.com/docs/en/api/messages/create) | x-api-key and [version header](https://platform.claude.com/docs/en/api/migration-2026-10-21), workspace ID for organization-scoped keys |
| Custom | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) | Optional Bearer key |

Native presets bind the API base to the provider. Only custom profiles accept a user-supplied endpoint. Direct routes require a public HTTPS address with a verified certificate. DNS results are checked and pinned, redirects are refused and service endpoints are protected. A remote loopback model may instead be reached through an authenticated SSH channel using HTTP on 127.0.0.1. A missing provider identifier in an older vault record selects the custom protocol.

The adapter normalizes final text and reported usage. A scoped ADK model emits one result per task. Parsed proposals must pass schema and mode checks. No provider or key is selected implicitly on failure. These adapters do not yet stream partial tokens or list a provider's models automatically.

The suggested IDs are editable conveniences drawn from the [Gemini](https://aistudio.google.com/docs/models/gemini-3.8-flash), [OpenAI](https://developers.openai.com/api/docs/models) and [Claude](https://platform.claude.com/docs/en/models/overview) catalogs. Availability and pricing depend on the provider account.
