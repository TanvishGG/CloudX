import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { rows, transaction, pool } from './client'
export async function migrate(db = pool) {
  await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(827623418)')
    await c.query(
      'create schema if not exists cloudx; create table if not exists cloudx.migrations(file text primary key, hash text not null, applied timestamptz default now())',
    )
    const path = new URL('./migrations/', import.meta.url)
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
