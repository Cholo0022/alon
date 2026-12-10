import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())

it('keeps background requests out of the loading indicator and still reports errors', async () => {
  const activity = vi.fn()
  const error = vi.fn()
  window.addEventListener('alon:activity', activity)
  window.addEventListener('alon:api-error', error)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: 'Consulta fallida' }, { status: 503 })),
  )
  try {
    const { apiFetch } = await import('./http')
    await apiFetch('/api/v1/alon/store-orders/pending-count', { showLoading: false })
    expect(activity).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledOnce()

    await apiFetch('/api/v1/alon/store-orders')
    expect(activity.mock.calls.map(([event]) => event.detail)).toEqual([1, 0])
  } finally {
    window.removeEventListener('alon:activity', activity)
    window.removeEventListener('alon:api-error', error)
  }
})

it('never automatically resends an unprotected user creation after a lost response', async () => {
  const writes = vi.fn(async () => {
    throw new TypeError('response lost after commit')
  })
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      url.endsWith('/auth/status')
        ? Promise.resolve(Response.json({ csrfToken: 'token' }))
        : writes(),
    ),
  )
  const { apiFetch } = await import('./http')
  await expect(apiFetch('/api/v1/auth/users', { method: 'POST', body: '{}' })).rejects.toThrow(
    'Consultá el listado actualizado',
  )
  expect(writes).toHaveBeenCalledOnce()
})

it('reuses one operation key if the response is lost and adds CSRF protection', async () => {
  const requests: RequestInit[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith('/auth/status')) return Response.json({ csrfToken: 'session-token' })
      requests.push(options ?? {})
      if (requests.length === 1) throw new TypeError('connection lost after commit')
      return Response.json({ id: 42 })
    }),
  )
  const { apiFetch } = await import('./http')
  const response = await apiFetch('/api/v1/operations/sales', { method: 'POST', body: '{}' })
  expect(response.ok).toBe(true)
  expect(requests).toHaveLength(2)
  const first = new Headers(requests[0].headers),
    second = new Headers(requests[1].headers)
  expect(first.get('X-CSRF-Token')).toBe('session-token')
  expect(first.get('Idempotency-Key')).toBeTruthy()
  expect(first.get('Idempotency-Key')).toBe(second.get('Idempotency-Key'))
})

it('notifies the app when an authenticated session has been revoked', async () => {
  const expired = vi.fn()
  window.addEventListener('alon:session-expired', expired)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: 'Sesión vencida' }, { status: 401 })),
  )
  const { apiFetch } = await import('./http')
  await apiFetch('/api/v1/alon/customers')
  expect(expired).toHaveBeenCalledOnce()
  window.removeEventListener('alon:session-expired', expired)
})

it('does not repeat a restore when its response is lost', async () => {
  const requests: RequestInit[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith('/auth/status')) return Response.json({ csrfToken: 'session-token' })
      requests.push(options ?? {})
      throw new TypeError('connection lost')
    }),
  )
  const { apiFetch } = await import('./http')
  await expect(
    apiFetch('/api/v1/backups/restore', { method: 'POST', body: new FormData(), retry: false }),
  ).rejects.toThrow('connection lost')
  expect(requests).toHaveLength(1)
  expect(new Headers(requests[0].headers).get('X-CSRF-Token')).toBe('session-token')
  expect('retry' in requests[0]).toBe(false)
})
