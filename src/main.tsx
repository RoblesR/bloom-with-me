import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
// Must load before anything reads storage: picks Supabase sync or local demo mode.
import './lib/cloud/cloud'
import App from './App.tsx'
// Registers featured signers' released clips as a sign library source.
import './lib/signers/store'
import { registerServiceWorker } from './lib/pwa/register'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { Analytics } from '@vercel/analytics/react'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <SpeedInsights />
      <Analytics />
    </BrowserRouter>
  </StrictMode>,
)
