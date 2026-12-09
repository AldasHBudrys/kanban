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

/**
 * Call /api/{path} and parse JSON. Throws ApiError on non-2xx so TanStack Query shows the error state.
 * Step 2 adds the login token header here.
 */
export async function api<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).errors)
  return res.status === 204 ? (undefined as T) : res.json()
}
