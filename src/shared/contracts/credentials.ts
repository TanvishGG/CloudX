import { z } from 'zod'
import { presets, type Preset } from '../providers'
import { path, host, port } from './workspace'
export const ssh = z
  .object({
    kind: z.literal('ssh'),
    host,
    port,
    root: path.optional(),
    username: z.string().min(1).max(128),
    password: z.string().max(2048).optional(),
    privateKey: z.string().max(65536).optional(),
    passphrase: z.string().max(2048).optional(),
  })
  .refine((s) => !!s.password !== !!s.privateKey)
export const ai = z
  .object({
    kind: z.literal('ai'),
    provider: z.enum(['custom', 'gemini', 'openai', 'claude']).default('custom'),
    workspaceId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{1,128}$/)
      .optional(),
    base: z.string().max(2048).url(),
    model: z.string().trim().min(1).max(200),
    key: z
      .string()
      .trim()
      .max(4096)
      .regex(/^[\x20-\x7e]*$/),
    route: z.enum(['direct', 'ssh']),
  })
  .refine(
    (p) =>
      p.provider === 'custom' ||
      (p.base === presets[p.provider].base &&
        p.route === 'direct' &&
        p.key.length > 0 &&
        (p.provider !== 'gemini' || /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p.model))),
  )
export const credential = z.union([ssh, ai])
export type Credential = z.infer<typeof credential>
export type Saved = { id: string; label: string } & (
  | { kind: 'ssh'; username: string; host: string; port: number; root: string }
  | { kind: 'ai'; provider: Preset; model: string; route: 'direct' | 'ssh'; endpoint: string }
  | { kind: 'unavailable' }
)
export type VaultState = { created: boolean; unlocked: boolean; saved: Saved[] }
