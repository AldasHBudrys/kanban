import { clearSession, getToken } from './auth'

/** Carries the HTTP status so pages can tell "not found" (404) from "server down". */
export class ApiError extends Error {
  status: number
  /** Laravel's per-field validation messages (422), e.g. { name: ["The name field is required."] }. */
  errors: Record<string, string[]>
  constructor(status: number, errors: Record<string, string[]> = {}) {
    super(`API ${status}`)
    this.status = status
    this.errors = errors
  }
}

/** The server's reason when it refused the input (e.g. "A board can have at most 30 columns."), or undefined. */
export const refusal = (error: unknown) => (error instanceof ApiError ? Object.values(error.errors)[0]?.[0] : undefined)

/**
 * Call /api/{path} and parse JSON. Sends the login token when there is one.
 * Throws ApiError on non-2xx so TanStack Query shows the error state.
 */
export async function api<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`/api/${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 401 && token) clearSession() // token expired or revoked: log out locally, RequireAuth sends us to /login
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).errors)
  return res.status === 204 ? (undefined as T) : res.json()
}

// Shapes returned by the backend (see BoardController::show: board → columns → cards, each sorted by position).
export type Card = { id: number; column_id: number; title: string; description: string | null; position: number }
export type Column = { id: number; board_id: number; name: string; position: number; cards: Card[] }
export type Board = { id: number; name: string; columns: Column[] }
