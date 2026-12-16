import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import { ApiError } from './api'
import { getToken, subscribe } from './auth'
import WakingUp from './components/WakingUp'
import './index.css'

const queryClient = new QueryClient({
  // Retry network/server errors (e.g. Render waking up), but not 4xx: a 404 board won't appear by asking again.
  defaultOptions: { queries: { retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 3 } },
})
// On logout (button or expired token) drop all cached server data, so the next user never sees the previous user's boards.
subscribe(() => getToken() || queryClient.clear())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <WakingUp />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
