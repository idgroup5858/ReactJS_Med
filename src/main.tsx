import '@fontsource-variable/inter/index.css'
import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { getLang } from './i18n'
import { router } from './app/router'

document.documentElement.lang = getLang() === 'ru' ? 'ru' : 'uz'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
