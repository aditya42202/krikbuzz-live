// @vitest-environment jsdom
import axios from 'axios'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from './api.js'

const originalAdapter = api.defaults.adapter

afterEach(() => {
  api.defaults.adapter = originalAdapter
  localStorage.clear()
  vi.restoreAllMocks()
})

it('refreshes an expired access token once and retries the original request', async () => {
  localStorage.setItem('krikbuzz-token', 'expired-access-token')
  const requests = []
  api.defaults.adapter = async config => {
    requests.push({ url: config.url, authorization: config.headers.Authorization })
    if (config.url === '/api/protected' && config.headers.Authorization === 'Bearer expired-access-token') {
      const response = {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: { message: 'Expired' },
      }
      throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, response)
    }
    if (config.url === '/api/auth/refresh') {
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { token: 'new-access-token', user: { id: 'fan-id', name: 'Fan' } },
      }
    }
    return { status: 200, statusText: 'OK', headers: {}, config, data: { ok: true } }
  }

  const response = await api.get('/api/protected')
  expect(response.data).toEqual({ ok: true })
  expect(requests.map(request => request.url)).toEqual([
    '/api/protected',
    '/api/auth/refresh',
    '/api/protected',
  ])
  expect(requests[2].authorization).toBe('Bearer new-access-token')
  expect(localStorage.getItem('krikbuzz-token')).toBe('new-access-token')
})
