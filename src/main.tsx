import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { RouterClient } from '@tanstack/react-router/ssr/client'
import { createRouter } from './router'
import './index.css'

const queryClient = new QueryClient()
const router = createRouter()
const root = document.getElementById('root')

if (!root) throw new Error('Root element was not found.')

const normalizePath = (path: string) => path.replace(/\/+$/, '') || '/'

if (root.dataset.prerenderPath && normalizePath(root.dataset.prerenderPath) === normalizePath(window.location.pathname)) {
  hydrateRoot(root, <StrictMode><QueryClientProvider client={queryClient}><RouterClient router={router} /></QueryClientProvider></StrictMode>)
} else {
  createRoot(root).render(<StrictMode><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></StrictMode>)
}
