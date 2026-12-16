import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { fail } from '@/server/core'

export const params = { memoryCost: 65536, timeCost: 3, parallelism: 1 }
export function seal(key: Buffer, plaintext: Buffer, ...context: string[]) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(JSON.stringify(['cloudx', 1, ...context])))
  return Buffer.concat([iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()])
}
export function open(key: Buffer, data: Buffer, ...context: string[]) {
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  decipher.setAAD(Buffer.from(JSON.stringify(['cloudx', 1, ...context])))
  decipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()])
}
let deriving = 0
export async function derive(password: string, salt: Buffer) {
  if (deriving >= 3) return fail('Vault busy. Try again shortly.', 429)
  deriving++
  try {
    return await argon2.hash(password, {
      type: argon2.argon2id,
      raw: true,
      hashLength: 32,
      salt,
      ...params,
    })
  } finally {
    deriving--
  }
}
