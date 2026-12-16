import { z } from 'zod'
export const path = z
  .string()
  .max(2048)
  .refine((p) => !/[\x00-\x1f]/.test(p))
export const host = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(/^[\da-z.:-]+$/)
export const port = z.number().int().min(1).max(65535)
export type Entry = {
  name: string
  kind: 'dir' | 'file' | 'link' | 'other'
  size: number
  mode: number
}
export type Document = { path: string; text: string; version: string }
export type Workspace = {
  id: string
  root: string
  host: string
  username: string
  capabilities: string
}
