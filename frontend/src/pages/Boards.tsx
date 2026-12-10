import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { clearSession, type User } from '../auth'

/** Placeholder until step 3 adds the board list. Calling /me proves the token works (a 401 logs you out). */
export default function Boards() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('me') })
  const logout = useMutation({
    mutationFn: () => api('logout', { method: 'POST' }),
    onSettled: clearSession, // log out locally even if the server call fails (e.g. backend asleep)
  })

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <title>Boards | Kanban</title>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Hello, {me.data?.name ?? '…'}</h1>
        <button onClick={() => logout.mutate()} disabled={logout.isPending}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-white disabled:opacity-60">
          {logout.isPending ? 'Logging out…' : 'Log out'}
        </button>
      </div>
      <p className="mt-4 text-slate-600">Your boards will appear here (step 5).</p>
    </main>
  )
}
