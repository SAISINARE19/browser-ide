import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import '@xyflow/react/dist/style.css'
import './index.css'
import App from './App.tsx'
import { queryClient } from './lib/queryClient'
import { AuthProvider } from './lib/auth'
import ClerkAuthProvider from './components/auth/ClerkAuthProvider'
import { Toaster } from './components/ui/sonner'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ClerkAuthProvider>
          <AuthProvider>
            <App />
            <Toaster richColors />
          </AuthProvider>
        </ClerkAuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
