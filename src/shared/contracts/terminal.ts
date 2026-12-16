import { z } from 'zod'
export const size = {
  cols: z.number().int().min(2).max(500),
  rows: z.number().int().min(1).max(250),
}
export const frame = z.object({
  v: z.literal(1),
  id: z.uuid(),
  seq: z.number().int().positive(),
  event: z.discriminatedUnion('type', [
    z.object({ type: z.literal('open'), ...size }),
    z.object({ type: z.literal('resize'), ...size }),
    z.object({ type: z.literal('input'), data: z.string().max(16384) }),
    z.object({
      type: z.literal('ack'),
      count: z
        .number()
        .int()
        .positive()
        .max(1024 * 1024),
    }),
    z.object({ type: z.literal('close') }),
  ]),
})
export type Event = z.infer<typeof frame>['event']
export type Reply = { v: 1; id: string; seq: number; type: 'data' | 'exit' | 'error'; data: string }
