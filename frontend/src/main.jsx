import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link } from 'react-router-dom'
import { LinkProvider } from '@astryxdesign/core/Link'
import { Theme } from '@astryxdesign/core/theme'
import './styles.css'
import App from './App.jsx'
import { AuthProvider } from './AuthContext.jsx'
import { foviTheme } from './themes/fovi/fovi.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* fovi only has light styles, so Astryx is pinned to light mode too */}
      <Theme theme={foviTheme} mode="light">
        <LinkProvider component={Link}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </LinkProvider>
      </Theme>
    </BrowserRouter>
  </StrictMode>,
)
