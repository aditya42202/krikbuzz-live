import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createApp } from '../app.js'

async function withServer(run) {
  const server = http.createServer(createApp())
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
}

test('health endpoint reports API and database connection status', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/api/health`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.status, 'ok')
    assert.equal(body.backend, 'ok')
    assert.equal(typeof body.database, 'string')
    assert.equal(typeof body.uptimeSeconds, 'number')
  })
})

test('administrator monitoring rejects unauthenticated requests', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/api/admin/monitoring`)
    assert.equal(response.status, 401)
  })
})

test('prediction and chat APIs require an authenticated fan before reaching storage', async () => {
  await withServer(async baseUrl => {
    const responses = await Promise.all([
      fetch(`${baseUrl}/api/matches/demo/predictions`),
      fetch(`${baseUrl}/api/matches/demo/predictions/me`),
      fetch(`${baseUrl}/api/matches/demo/leaderboard/me`),
      fetch(`${baseUrl}/api/matches/demo/chat`),
      fetch(`${baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello' }),
      }),
      fetch(`${baseUrl}/api/matches/demo/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Who is ahead?' }),
      }),
    ])
    assert.deepEqual(responses.map(response => response.status), [401, 401, 401, 401, 401, 401])
  })
})

test('API rejects browser origins outside the configured allowlist', async () => {
  const previousClientUrl = process.env.CLIENT_URL
  process.env.CLIENT_URL = 'http://localhost:5173'
  try {
    await withServer(async baseUrl => {
      const response = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://untrusted.example' },
      })
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), { message: 'Origin is not allowed' })
    })
  } finally {
    if (previousClientUrl === undefined) delete process.env.CLIENT_URL
    else process.env.CLIENT_URL = previousClientUrl
  }
})

test('CORS preflight allows deployed and local origins', async () => {
  await withServer(async baseUrl => {
    for (const origin of [
      'https://krikbuzz-live-eight-rho.vercel.app',
      'http://localhost:5173',
    ]) {
      const response = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type, Authorization',
        },
      })
      assert.equal(response.status, 204)
      assert.equal(response.headers.get('access-control-allow-origin'), origin)
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true')
      assert.match(response.headers.get('access-control-allow-methods'), /POST/)
      assert.match(response.headers.get('access-control-allow-headers'), /Content-Type/i)
      assert.match(response.headers.get('access-control-allow-headers'), /Authorization/i)
    }
  })
})
