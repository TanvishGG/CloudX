// Suggestions only. Provider accounts may have access to different models.
export const presets = {
  gemini: {
    name: 'Gemini',
    company: 'Google',
    base: 'https://generativelanguage.googleapis.com/v1beta',
    models: ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'],
    keys: 'https://aistudio.google.com/apikey',
    protocol: 'GenerateContent',
  },
  openai: {
    name: 'OpenAI',
    company: 'OpenAI',
    base: 'https://api.openai.com/v1',
    models: ['gpt-5-mini', 'gpt-6.2-sol', 'gpt-6.3-astra'],
    keys: 'https://platform.openai.com/api-keys',
    protocol: 'Responses',
  },
  claude: {
    name: 'Claude',
    company: 'Anthropic',
    base: 'https://api.anthropic.com/v1',
    models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'],
    keys: 'https://platform.claude.com/settings/keys',
    protocol: 'Messages',
  },
  custom: {
    name: 'Custom',
    company: 'OpenAI-compatible',
    base: '',
    models: [],
    keys: '',
    protocol: 'Chat Completions',
  },
} as const
export type Preset = keyof typeof presets
export const providerIds = Object.keys(presets) as Preset[]

export type Profile = { model: string; base: string }
