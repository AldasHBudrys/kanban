import { useSyncExternalStore } from 'react'

export type User = { id: number; name: string; email: string }
export type Session = { token: string; user: User }

const KEY = 'kanban-session' // app-specific: other apps on the same origin (e.g. localhost:5173 in dev) may use 'auth'
const listeners = new Set<() => void>()

/**
 * Who is logged in: kept in a module variable (fast reads) and mirrored to localStorage (survives a refresh).
 * Trade-off: a script injected into the page could read the token; acceptable for a demo (see DECISIONS.md).
 */
let session: Session | null = load()

function load(): Session | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof stored?.token === 'string' ? stored : null // anything else isn't a session we wrote
  } catch {
    return null // corrupt value, or no localStorage (tests): start logged out
  }
}

function save(next: Session | null) {
  session = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((notify) => notify()) // re-render every component using useSession()
}

export const setSession = (next: Session) => save(next)
export const clearSession = () => save(null)
export const getToken = () => session?.token ?? null

export const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => void listeners.delete(notify)
}

/** React hook: the current session (or null). Re-renders when someone logs in or out. */
export const useSession = () => useSyncExternalStore(subscribe, () => session)

/** Where to go after login. Only local paths: "//evil.com" or "/\evil.com" would leave the site (open redirect). */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/boards')
