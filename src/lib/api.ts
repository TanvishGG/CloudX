export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  if (response.status === 401 && !path.startsWith('auth/')) {
    throw new ApiError('Session expired. Sign in again and reconnect to your workspace.', 401)
  }
  const data = await response.json().catch(() => {
    throw new ApiError('CloudX returned an unreadable response. Please try again.', response.status)
  })
  if (!response.ok)
    throw new ApiError(
      typeof data?.error === 'string' ? data.error : 'Request failed',
      response.status,
    )
  return data
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Connection failed'
}
export async function googleLogin() {
  const { url } = await api<{ url: string }>('auth/google', {})
  location.assign(url)
}
