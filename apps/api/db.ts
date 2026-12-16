import { Pool, type PoolClient, type QueryResultRow } from 'pg'
import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export function tlsOptions(u: URL, target?: string) {
  // An explicit exception applies only to this exact host, port and database.
  if (target && target === u.host + u.pathname) return false
  return { rejectUnauthorized: true }
}
export function connect(url: string, target?: string) {
  const u = new URL(url)
  if (!['postgresql:', 'postgres:'].includes(u.protocol) || u.search || u.hash)
    throw Error('Use a plain PostgreSQL URL with no connection overrides')
  return new Pool({
    host: u.hostname.replace(/^\[|\]$/g, ''),
    port: Number(u.port || 5432),
    database: decodeURIComponent(u.pathname.slice(1)),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    ssl: tlsOptions(u, target),
    max: 10,
    connectionTimeoutMillis: 15000,
    statement_timeout: 10000,
    idle_in_transaction_session_timeout: 15000,
  })
}
export const pool = process.env.DATABASE_URL
  ? connect(process.env.DATABASE_URL, process.env.DATABASE_PLAINTEXT_TARGET)
  : undefined
if (pool?.options.ssl === false)
  console.warn('Warning: the selected PostgreSQL endpoint uses an unencrypted connection.')
pool?.on('error', () => console.error('Database connection lost'))
export async function transaction<T>(fn: (c: PoolClient) => Promise<T>, db = pool) {
  if (!db) throw Error('Missing database')
  const c = await db.connect()
  try {
    await c.query('BEGIN')
    const result = await fn(c)
    await c.query('COMMIT')
    return result
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}
export async function rows<T extends QueryResultRow>(
  sql: string,
  args: unknown[] = [],
  db: Pool | PoolClient | undefined = pool,
) {
  if (!db) throw Error('Missing database')
  return (await db.query<T>(sql, args)).rows
}
export async function migrate(db = pool) {
  await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(827623418)')
    await c.query(
      'create schema if not exists cloudx; create table if not exists cloudx.migrations(file text primary key, hash text not null, applied timestamptz default now())',
    )
    const path = new URL('../../db/migrations/', import.meta.url)
    for (const file of (await readdir(path)).filter((n) => n.endsWith('.sql')).sort()) {
      const sql = await readFile(new URL(file, path), 'utf8')
      const hash = createHash('sha256').update(sql).digest('hex')
      const [existing] = await rows<{ hash: string }>(
        'select hash from cloudx.migrations where file=$1',
        [file],
        c,
      )
      if (existing) {
        if (existing.hash !== hash) throw Error('Migration drift')
        continue
      }
      await c.query(sql)
      await c.query('insert into cloudx.migrations(file,hash) values($1,$2)', [file, hash])
    }
  }, db)
}
