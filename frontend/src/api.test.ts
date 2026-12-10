import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './api'
import { clearSession, getToken, setSession } from './auth'

const respond = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })))

// Vitest runs in Node, which has no localStorage: a Map stands in for it.
beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
})
afterEach(() => {
  clearSession()
  vi.unstubAllGlobals()
})

const login = () => setSession({ token: 'tok123', user: { id: 1, name: 'Ada', email: 'ada@example.test' } })

describe('api', () => {
  it('returns the parsed JSON on success', async () => {
    respond(200, { status: 'ok' })
    expect(await api('health')).toEqual({ status: 'ok' })
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.objectContaining({ method: 'GET' }))
  })

  it('returns undefined for 204 No Content', async () => {
    respond(204)
    expect(await api('boards/1', { method: 'DELETE' })).toBeUndefined()
  })

  it('throws ApiError with the status and Laravel validation errors', async () => {
    respond(422, { message: 'Invalid', errors: { name: ['The name field is required.'] } })
    const call = api('boards', { method: 'POST', body: {} })
    await expect(call).rejects.toBeInstanceOf(ApiError)
    await expect(call).rejects.toMatchObject({ status: 422, errors: { name: ['The name field is required.'] } })
  })

  it('throws ApiError even when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502</html>', { status: 502 })))
    await expect(api('health')).rejects.toMatchObject({ status: 502, errors: {} })
  })

  it('sends the login token as a Bearer header', async () => {
    login()
    respond(200, {})
    await api('me')
    expect(fetch).toHaveBeenCalledWith('/api/me', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer tok123' }) }))
  })

  it('logs out locally when the server says the token is no longer valid (401)', async () => {
    login()
    respond(401, { message: 'Unauthenticated.' })
    await expect(api('me')).rejects.toMatchObject({ status: 401 })
    expect(getToken()).toBeNull()
  })
})
