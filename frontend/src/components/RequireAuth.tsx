import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useSession } from '../auth'

/** Route guard: logged-out visitors go to /login and come back here afterwards (?next=). The API enforces this too (401). */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession()
  const { pathname, search } = useLocation()
  return session ? children : <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
}
