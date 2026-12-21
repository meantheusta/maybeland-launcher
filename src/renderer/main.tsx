import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'

import '@fontsource-variable/onest'
import '@fontsource/tiny5/cyrillic-400.css'
import '@fontsource/tiny5/cyrillic-ext-400.css'
import '@fontsource/tiny5/latin-400.css'
import '@fontsource/tiny5/latin-ext-400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource-variable/unbounded'
import '@fontsource/literata/400.css'
import '@fontsource/literata/600.css'

import '../site/theme.css'
import '../site/skin.css'
import './styles/launcher-chrome.css'

import { SessionProvider, ToastHost } from '../site/lib/state'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastHost>
          <SessionProvider>
            <App />
          </SessionProvider>
        </ToastHost>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>
)
