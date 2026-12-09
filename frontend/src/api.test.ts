import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './api'

const respond = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })))

afterEach(() => vi.unstubAllGlobals())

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
})
