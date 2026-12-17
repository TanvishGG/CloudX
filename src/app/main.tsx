import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './layout'
import '@fontsource-variable/inter/index.css'
import './globals.css'
import '@/features/auth/auth.css'
import 'lenis/dist/lenis.css'
import '@/features/site/site.css'

const container = document.getElementById('root')!
const preview = location.pathname.match(/^\/preview\/([a-f0-9]{32})$/)
if (preview) {
  document.title = 'Preview · CloudX'
  const { Preview } = await import('@/features/preview/Preview')
  createRoot(container).render(<Preview id={preview[1]} />)
} else if (container.hasChildNodes()) hydrateRoot(container, <App />)
else createRoot(container).render(<App />)
