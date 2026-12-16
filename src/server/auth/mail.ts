import { createTransport } from 'nodemailer'

export function smtpOptions(env: NodeJS.ProcessEnv) {
  const host = env.SMTP_HOST || env.EMAIL_HOST
  const user = env.SMTP_USER || env.EMAIL_USER
  const pass = env.SMTP_PASSWORD || env.EMAIL_PASS
  const from = env.SMTP_FROM || user
  const port = Number(env.SMTP_PORT || 587)
  if (!host || !from || !!user !== !!pass || !Number.isInteger(port) || port < 1 || port > 65535)
    return
  return {
    from,
    transport: {
      host,
      port,
      secure: port === 465,
      requireTLS: true,
      tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
    },
  }
}

export const mail = smtpOptions(process.env)
export const smtp = mail ? createTransport(mail.transport) : undefined
