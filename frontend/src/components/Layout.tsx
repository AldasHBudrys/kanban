import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, Outlet } from 'react-router'
import { api } from '../api'
import { clearSession, type User } from '../auth'

/** Header for logged-in pages (logo, name, log out) + the current page in <Outlet />. */
export default function Layout() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('me') }) // also proves the token works (a 401 logs you out)
  const logout = useMutation({
    mutationFn: () => api('logout', { method: 'POST' }),
    onSettled: clearSession, // log out locally even if the server call fails (e.g. backend asleep)
  })

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="flex items-center gap-4 px-4 py-3">
          <Link to="/boards" className="text-lg font-extrabold tracking-tight">Kanban</Link>
          <span className="ml-auto text-sm text-slate-600">{me.data?.name}</span>
          <button onClick={() => logout.mutate()} disabled={logout.isPending}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
            {logout.isPending ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </header>
      <Outlet />
    </>
  )
}
