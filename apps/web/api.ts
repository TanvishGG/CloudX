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
  const data = await response.json()
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('auth/')) location.reload()
    throw Error(data.error || 'Request failed')
  }
  return data
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Connection failed'
}
export async function googleLogin() {
  const { url } = await api<{ url: string }>('auth/google', {})
  location.assign(url)
}
