import { describe, expect, it } from 'vitest'
import { safeNext } from './auth'

// After login we redirect to ?next=… — it must stay on this site, or a crafted link could send users to a phishing page.
describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/boards')).toBe('/boards')
    expect(safeNext('/boards/7?card=3')).toBe('/boards/7?card=3')
  })

  it.each(['//evil.com', '/\\evil.com', 'https://evil.com', 'boards', '', null])('rejects %j → /boards', (next) => {
    expect(safeNext(next)).toBe('/boards')
  })
})
