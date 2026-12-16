import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './layout'
import '@fontsource-variable/inter/index.css'
import './globals.css'
import '@/features/auth/auth.css'
import 'lenis/dist/lenis.css'
import '@/features/site/site.css'

const container = document.getElementById('root')!
if (container.hasChildNodes()) hydrateRoot(container, <App />)
else createRoot(container).render(<App />)
