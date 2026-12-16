import { smtp } from '@/server/auth/mail'

try {
  if (!smtp) throw new Error('missing')
  await smtp.verify()
  console.log('SMTP handshake and authentication succeeded. No message sent.')
} catch (e) {
  const { code, responseCode, response } = e as {
    code?: string
    responseCode?: number
    response?: string
  }
  console.error(
    'SMTP verification failed',
    code || 'configuration',
    responseCode || '',
    response?.match(/\b[45]\.\d+\.\d+\b/)?.[0] || '',
  )
  if (response?.toLowerCase().includes('disabled'))
    console.error('SMTP authentication disabled by provider.')
  process.exitCode = 1
} finally {
  smtp?.close()
}
