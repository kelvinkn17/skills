import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import { createRoot } from 'react-dom/client'
import { inject } from '@vercel/analytics'
import Page from './site/Page'

// Production only, so dev and local previews stay quiet. The script is served by Vercel at /_vercel
if (import.meta.env.PROD) inject({ mode: 'production' })

createRoot(document.getElementById('root')!).render(<Page />)
