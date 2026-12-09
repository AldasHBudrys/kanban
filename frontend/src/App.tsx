import { useQuery } from '@tanstack/react-query'
import { api } from './api'

type Health = { status: string; db: string }

// Step 1 hello world: proves the whole chain (browser → /api rewrite or proxy → Laravel → Postgres) works.
export default function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('health') })

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-bold">Kanban</h1>
      <p className="mt-4" role="status">
        {health.isPending && 'Checking the API… (the backend can take ~1 min to wake up after idling)'}
        {health.isError && <span className="text-red-700">API error: {health.error.message}</span>}
        {health.data && `API: ${health.data.status} / DB: ${health.data.db}`}
      </p>
    </main>
  )
}
