import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerHandlers } from '../../background/handlers'
import { startMailPolling } from '../../background/notifications'
import { handleOAuthCallback, installChromeShim } from './platform/chrome-shim'
import App from './App'
import { ToastProvider } from './components/Toast'
import { startTheme } from './theme'
import './styles.css'

// The sign-in pop-up lands back on this page with the authorization code; it only reports to the
// opener and closes. Any other page load starts the app.
if (!handleOAuthCallback()) {
  installChromeShim()
  registerHandlers()
  startMailPolling()
  startTheme()

  const container = document.getElementById('courier-root')
  if (!container) throw new Error('Root element missing')

  createRoot(container).render(
    <StrictMode>
      <ToastProvider>
        <App />
      </ToastProvider>
    </StrictMode>
  )
}
