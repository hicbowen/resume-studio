import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // On first install the worker missed the initial page. Replay only assets
  // actually used, reusing the HTTP cache instead of prefetching every font.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    for (const resource of performance.getEntriesByType('resource')) {
      const url = new URL(resource.name)
      if (url.origin === location.origin && url.pathname.startsWith('/assets/')) {
        void fetch(url, { cache: 'force-cache' }).catch(() => undefined)
      }
    }
  }, { once: true })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is optional for offline enhancement.
    })
  })
}
