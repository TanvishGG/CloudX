import { policies } from './policies'
export const accountPaths = ['/login', '/signup', '/app']
export const htmlFile = (path: string) =>
  accountPaths.includes(path)
    ? 'account.html'
    : path === '/'
      ? 'index.html'
      : path.slice(1) + '.html'
export const pageTitles: Record<string, string> = {
  '/': 'CloudX — Your server. Your IDE.',
  '/workspace': 'Remote workspace',
  '/providers': 'AI providers',
  '/security': 'Security',
  '/docs': 'Getting started',
  ...Object.fromEntries(Object.entries(policies).map(([path, a]) => [path, a.title])),
}
