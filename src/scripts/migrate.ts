import { migrate } from '@/server/db/migrate'
import { pool, rows } from '@/server/db/client'
try {
  const [check] = await rows<{ allowed: boolean; tls: boolean }>(
    `select case when to_regnamespace('cloudx') is null then has_database_privilege(current_database(),'CREATE') else has_schema_privilege('cloudx','CREATE') end as allowed, (select ssl from pg_stat_ssl where pid=pg_backend_pid()) as tls`,
  )
  if (!check.allowed) throw Error('Missing schema permission')
  await migrate()
  const [state] = await rows<{ tables: string; migrations: string }>(
    `select (select count(*) from pg_tables where schemaname='cloudx') as tables, count(*) as migrations from cloudx.migrations`,
  )
  console.log('CloudX schema up to date', state)
} catch (e) {
  console.error(
    'Migration failed:',
    e instanceof Error && /SSL|certificate|Migration drift|Missing/.test(e.message)
      ? e.message
      : 'Check database connectivity and schema permissions',
    (e as { code?: string }).code ?? '',
  )
  process.exitCode = 1
} finally {
  await pool?.end()
}
