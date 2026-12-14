import { describe, expect, it } from 'vitest'
import { clearAccountLink, readAccountLink } from './authClient'

describe('account links', () => {
  it('recognises confirmation and reset links', () => {
    expect(readAccountLink(new URL('http://app/?account=verified'))).toEqual({ kind: 'verified' })
    expect(readAccountLink(new URL('http://app/?account=reset-password&token=abc'))).toEqual({ kind: 'reset-password', token: 'abc' })
    expect(readAccountLink(new URL('http://app/?account=reset-password&error=INVALID_TOKEN'))).toMatchObject({ kind: 'error', message: expect.stringContaining('expired') })
    expect(readAccountLink(new URL('http://app/?account=google&error=access_denied'))).toMatchObject({ kind: 'error' })
    expect(readAccountLink(new URL('http://app/'))).toBeNull()
  })

  it('removes one-time parameters and keeps the rest', () => {
    expect(clearAccountLink(new URL('http://app/?account=reset-password&token=abc&keep=1#top'))).toBe('/?keep=1#top')
  })
})
