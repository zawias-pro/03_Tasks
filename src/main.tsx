import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import { App } from './App.tsx'

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      const update = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) {
          void registration.update().catch(() => {})
        }
      }
      window.setInterval(update, 60000)
      document.addEventListener('visibilitychange', update)
    },
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
