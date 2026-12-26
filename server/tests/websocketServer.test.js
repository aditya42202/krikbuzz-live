import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import WebSocket from 'ws'
import { attachWebSocketServer, closeWebSocketServer } from '../websocket/websocketServer.js'

function persistedBall(matchId, seq, overrides = {}) {
  return {
    matchId,
    seq,
    innings: 1,
    overNumber: 0,
    ballNumber: seq,
    timestamp: new Date(seq * 1000),
    runs: 1,
    totalRuns: 1,
    wicket: false,
    commentary: `Persisted delivery ${seq}`,
    ...overrides,
  }
}

function createStore(matches = { demo: { matchId: 'demo', lastBallSeq: 0 } }) {
  const balls = new Map()
  return {
    matches,
    balls,
    async findMatch(matchId) {
      return matches[matchId] || null
    },
    async findBalls(matchId, since, through, limit) {
      return [...balls.values()]
        .filter(ball => ball.matchId === matchId && ball.seq > since && ball.seq <= through)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
    },
    persist(ball) {
      balls.set(`${ball.matchId}:${ball.seq}`, ball)
      matches[ball.matchId].lastBallSeq = Math.max(matches[ball.matchId].lastBallSeq, ball.seq)
    },
  }
}

async function createHarness(options = {}) {
  const server = http.createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const store = options.store || createStore()
  const wss = attachWebSocketServer(server, {
    findMatch: store.findMatch.bind(store),
    findBalls: store.findBalls.bind(store),
    allowedOrigins: ['http://localhost:5173'],
    heartbeatIntervalMs: 60000,
    logger: { error() {}, warn() {} },
    ...options,
  })
  return {
    server,
    store,
    wss,
    url: `ws://127.0.0.1:${server.address().port}/ws`,
    async close() {
      await closeWebSocketServer(wss, server)
      if (server.listening) await new Promise(resolve => server.close(resolve))
    },
  }
}

async function connect(url, headers) {
  const socket = new WebSocket(url, { headers })
  const messages = []
  socket.on('message', data => messages.push(JSON.parse(data.toString())))
  await new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  return { socket, messages }
}

async function waitForMessages(client, count) {
  if (client.messages.length >= count) return client.messages
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${count} WebSocket events`)), 2000)
    const check = () => {
      if (client.messages.length < count) return
      clearTimeout(timeout)
      client.socket.off('message', check)
      resolve()
    }
    client.socket.on('message', check)
    check()
  })
  return client.messages
}

async function waitForConnectionCount(harness, matchId, count) {
  const deadline = Date.now() + 2000
  while ((harness.wss.getActiveConnections()[matchId] || 0) !== count && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.equal(harness.wss.getActiveConnections()[matchId] || 0, count)
}

test('rejects invalid subscriptions and disallowed browser origins', async () => {
  const harness = await createHarness()
  try {
    for (const [query, expectedStatus] of [
      ['matchId=bad%21&since=0', 400],
      ['matchId=demo&since=-1', 400],
      ['matchId=demo&since=1.5', 400],
      ['matchId=missing&since=0', 404],
    ]) {
      const request = new WebSocket(`${harness.url}?${query}`)
      const status = await new Promise(resolve => {
        request.once('unexpected-response', (_req, response) => resolve(response.statusCode))
        request.once('error', () => {})
      })
      assert.equal(status, expectedStatus)
    }

    const blocked = new WebSocket(`${harness.url}?matchId=demo`, {
      headers: { Origin: 'https://untrusted.example' },
    })
    const status = await new Promise(resolve => {
      blocked.once('unexpected-response', (_req, response) => resolve(response.statusCode))
      blocked.once('error', () => {})
    })
    assert.equal(status, 403)
    assert.equal(harness.wss.getMetrics().failedConnections, 5)
  } finally {
    await harness.close()
  }
})

test('broadcasts each persisted event to same-match clients only and tracks cleanup', async () => {
  const store = createStore({
    demo: { matchId: 'demo', lastBallSeq: 0 },
    other: { matchId: 'other', lastBallSeq: 0 },
  })
  const harness = await createHarness({ store })
  const clients = []
  try {
    const first = await connect(`${harness.url}?matchId=demo&since=0`)
    const second = await connect(`${harness.url}?matchId=demo&since=0`)
    const other = await connect(`${harness.url}?matchId=other&since=0`)
    clients.push(first, second, other)

    const delivery = persistedBall('demo', 1, { runs: 4, totalRuns: 4 })
    store.persist(delivery)
    assert.equal(harness.wss.publishPersistedBall(delivery), true)
    assert.equal(harness.wss.publishPersistedBall(delivery), false)
    await Promise.all([waitForMessages(first, 1), waitForMessages(second, 1)])
    assert.deepEqual(first.messages[0], {
      type: 'ball', seq: 1, matchId: 'demo', innings: 1, overNumber: 0,
      ballNumber: 1, timestamp: new Date(1000).toISOString(),
      runs: 4, totalRuns: 4, wicket: false, commentary: 'Persisted delivery 1',
      aiCommentary: '', aiCommentaryStatus: 'unavailable',
    })
    assert.equal(other.messages.length, 0)
    assert.deepEqual(harness.wss.getActiveConnections(), { demo: 2, other: 1 })
    const metrics = harness.wss.getMetrics()
    assert.equal(metrics.connectedClients, 3)
    assert.equal(metrics.totalEventsBroadcast, 2)
    assert.equal(typeof metrics.averageSendLatencyMs, 'number')

    first.socket.close()
    await new Promise(resolve => first.socket.once('close', resolve))
    await waitForConnectionCount(harness, 'demo', 1)
    assert.deepEqual(harness.wss.getActiveConnections(), { demo: 1, other: 1 })
  } finally {
    clients.forEach(client => client.socket.terminate())
    await harness.close()
  }
})

test('broadcasts auxiliary match events without changing ball sequence handling', async () => {
  const store = createStore({
    demo: { matchId: 'demo', lastBallSeq: 0 },
    other: { matchId: 'other', lastBallSeq: 0 },
  })
  const harness = await createHarness({ store })
  const clients = []
  try {
    const matchClient = await connect(`${harness.url}?matchId=demo&since=0`)
    const secondMatchClient = await connect(`${harness.url}?matchId=demo&since=0`)
    const otherClient = await connect(`${harness.url}?matchId=other&since=0`)
    clients.push(matchClient, secondMatchClient, otherClient)

    const first = persistedBall('demo', 1)
    store.persist(first)
    harness.wss.publishPersistedBall(first)
    const chat = { type: 'chat', matchId: 'demo', message: { id: 'm1', text: 'Good over' } }
    assert.equal(harness.wss.publishMatchEvent(chat), true)
    assert.equal(harness.wss.publishMatchEvent({
      type: 'ai_commentary', matchId: 'demo', seq: 1, commentary: 'A verified line',
    }), true)
    assert.equal(harness.wss.publishMatchEvent({
      type: 'ai_summary', matchId: 'demo', innings: 1, highlights: ['Verified highlight'],
    }), true)
    const second = persistedBall('demo', 2)
    store.persist(second)
    harness.wss.publishPersistedBall(second)

    await Promise.all([waitForMessages(matchClient, 5), waitForMessages(secondMatchClient, 5)])
    assert.deepEqual(matchClient.messages.map(event => event.type), [
      'ball', 'chat', 'ai_commentary', 'ai_summary', 'ball',
    ])
    assert.deepEqual(matchClient.messages.filter(event => event.type === 'ball').map(event => event.seq), [1, 2])
    assert.deepEqual(secondMatchClient.messages, matchClient.messages)
    assert.equal(otherClient.messages.length, 0)
    assert.throws(() => harness.wss.publishMatchEvent({ type: 'ball', matchId: 'demo' }), /supported match events/)
  } finally {
    clients.forEach(client => client.socket.terminate())
    await harness.close()
  }
})

test('a failed WebSocket send removes the client once and suppresses duplicate callback errors', async () => {
  const warnings = []
  const harness = await createHarness({
    logger: { error() {}, warn(message) { warnings.push(message) } },
  })
  let client
  try {
    client = await connect(`${harness.url}?matchId=demo&since=0`)
    await new Promise(resolve => setTimeout(resolve, 10))
    const [serverSocket] = harness.wss.clients
    serverSocket.send = (_data, callback) => {
      setImmediate(() => callback(new Error('simulated socket closure')))
    }

    harness.wss.publishMatchEvent({ type: 'chat', matchId: 'demo', message: { id: 'm1' } })
    harness.wss.publishMatchEvent({ type: 'chat', matchId: 'demo', message: { id: 'm2' } })
    await new Promise(resolve => setTimeout(resolve, 10))

    assert.equal(warnings.length, 1)
    assert.equal(harness.wss.getMetrics().failedConnections, 1)
    assert.deepEqual(harness.wss.getActiveConnections(), {})
  } finally {
    client?.socket.terminate()
    await harness.close()
  }
})

test('replays all persisted events after since in ascending sequence order', async () => {
  const store = createStore()
  for (let seq = 1; seq <= 5; seq += 1) store.persist(persistedBall('demo', seq))
  const harness = await createHarness({ store })
  try {
    const client = await connect(`${harness.url}?matchId=demo&since=2`)
    await waitForMessages(client, 3)
    assert.deepEqual(client.messages.map(event => event.seq), [3, 4, 5])
    client.socket.terminate()
  } finally {
    await harness.close()
  }
})

test('buffers live events during replay and sends replay before newer events', async () => {
  const store = createStore()
  store.persist(persistedBall('demo', 1))
  let releaseReplay
  let notifyReplayStarted
  const replayGate = new Promise(resolve => { releaseReplay = resolve })
  const replayStarted = new Promise(resolve => { notifyReplayStarted = resolve })
  const findBalls = async (...args) => {
    notifyReplayStarted()
    await replayGate
    return store.findBalls(...args)
  }
  const harness = await createHarness({ store, findBalls })
  let client
  try {
    client = await connect(`${harness.url}?matchId=demo&since=0`)
    await replayStarted
    store.persist(persistedBall('demo', 2))
    harness.wss.publishPersistedBall(store.balls.get('demo:2'))
    assert.equal(client.messages.length, 0)

    releaseReplay()
    await waitForMessages(client, 2)
    assert.deepEqual(client.messages.map(event => event.seq), [1, 2])
    assert.equal(new Set(client.messages.map(event => `${event.matchId}:${event.seq}`)).size, 2)
  } finally {
    releaseReplay?.()
    client?.socket.terminate()
    await harness.close()
  }
})

test('delivers an event to ten concurrent clients within the one-second target', async t => {
  const store = createStore()
  const harness = await createHarness({ store })
  const clients = []
  try {
    for (let index = 0; index < 10; index += 1) {
      clients.push(await connect(`${harness.url}?matchId=demo&since=0`))
    }
    const delivery = persistedBall('demo', 1)
    store.persist(delivery)
    const started = performance.now()
    harness.wss.publishPersistedBall(delivery)
    await Promise.all(clients.map(client => waitForMessages(client, 1)))
    const latencyMs = performance.now() - started
    t.diagnostic(`10-client broadcast delivery: ${latencyMs.toFixed(2)} ms`)
    assert.ok(latencyMs < 1000)
    assert.ok(clients.every(client => client.messages[0].seq === 1))
  } finally {
    clients.forEach(client => client.socket.terminate())
    await harness.close()
  }
})
