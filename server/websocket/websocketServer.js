import { WebSocketServer, WebSocket } from 'ws'
import { performance } from 'node:perf_hooks'
import Ball from '../models/Ball.js'
import Match from '../models/Match.js'

const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/
const REPLAY_PAGE_SIZE = 500
const MAX_BUFFERED_EVENTS = 5000
const MAX_BUFFERED_BYTES = 1024 * 1024
const MAX_MESSAGE_BYTES = 1024
const HEARTBEAT_INTERVAL_MS = 30000
const MAX_SOCKET_BUFFERED_BYTES = 1024 * 1024
const MAX_BUFFERED_AUXILIARY_EVENTS = 500
const MATCH_EVENT_TYPES = new Set(['chat', 'prediction_locked', 'prediction_result', 'leaderboard_update', 'ai_commentary', 'ai_summary'])
let activeWebSocketServer = null

function configuredOrigins() {
  return [
    'https://krikbuzz-live-eight-rho.vercel.app',
    'http://localhost:5173',
    ...(process.env.CLIENT_URL || '').split(','),
  ]
    .map(origin => origin.trim())
    .map(origin => {
      try { return new URL(origin).origin } catch { return origin }
    })
    .filter(Boolean)
}

function rejectUpgrade(socket, status, message) {
  const body = JSON.stringify({ message })
  socket.end(
    `HTTP/1.1 ${status} ${status === 400 ? 'Bad Request' : status === 403 ? 'Forbidden' : status === 404 ? 'Not Found' : status === 503 ? 'Service Unavailable' : 'Internal Server Error'}\r\n` +
    'Connection: close\r\n' +
    'Content-Type: application/json\r\n' +
    `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`,
  )
}

function eventFromBall(ball) {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    timestamp: ball.timestamp,
    innings: ball.innings,
    overNumber: ball.overNumber,
    ballNumber: ball.ballNumber,
    runs: ball.runs,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    commentary: ball.commentary,
    aiCommentary: ball.aiCommentary || '',
    aiCommentaryStatus: ball.aiCommentaryStatus || 'unavailable',
  }
}

export function attachWebSocketServer(server, {
  findMatch = matchId => Match.findOne({ matchId }).select('matchId lastBallSeq').lean(),
  findBalls = (matchId, since, through, limit) => Ball.find({
    matchId,
    seq: { $gt: since, $lte: through },
  }).sort({ seq: 1 }).limit(limit).lean(),
  allowedOrigins = configuredOrigins(),
  logger = console,
  heartbeatIntervalMs = HEARTBEAT_INTERVAL_MS,
  maxSocketBufferedBytes = MAX_SOCKET_BUFFERED_BYTES,
  maxBufferedEvents = MAX_BUFFERED_EVENTS,
} = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES })
  const matches = new Map()
  const lastPublishedSequence = new Map()
  const subscriptions = new WeakMap()
  let failedConnections = 0
  let totalEventsBroadcast = 0
  let totalSendLatencyMs = 0
  let completedSends = 0

  const reject = (socket, status, message) => {
    failedConnections += 1
    rejectUpgrade(socket, status, message)
  }

  function removeSubscription(socket) {
    const subscription = subscriptions.get(socket)
    if (!subscription) return
    subscription.closed = true
    const clients = matches.get(subscription.matchId)
    clients?.delete(socket)
    if (clients?.size === 0) {
      matches.delete(subscription.matchId)
      lastPublishedSequence.delete(subscription.matchId)
    }
    subscriptions.delete(socket)
  }

  function closeSlowClient(socket) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close(1013, 'Client cannot keep up')
      setTimeout(() => {
        if (socket.readyState !== WebSocket.CLOSED) socket.terminate()
      }, 1000).unref?.()
    }
    removeSubscription(socket)
  }

  function handleSendFailure(socket, subscription) {
    if (subscription.closed) return
    failedConnections += 1
    logger.warn('WebSocket client disconnected before an event could be sent.')
    removeSubscription(socket)
    if (socket.readyState !== WebSocket.CLOSED) socket.terminate()
  }

  function sendEvent(socket, subscription, event) {
    if (subscription.closed || socket.readyState !== WebSocket.OPEN) return false
    if (event.seq <= subscription.lastSentSequence) return true
    if (socket.bufferedAmount > maxSocketBufferedBytes) {
      closeSlowClient(socket)
      return false
    }

    subscription.lastSentSequence = event.seq
    const sentAt = performance.now()
    socket.send(JSON.stringify(event), error => {
      if (subscription.closed) return
      if (error) {
        handleSendFailure(socket, subscription)
        return
      }
      totalEventsBroadcast += 1
      totalSendLatencyMs += performance.now() - sentAt
      completedSends += 1
    })
    return true
  }

  function sendMatchEvent(socket, subscription, event) {
    if (subscription.closed || socket.readyState !== WebSocket.OPEN) return false
    if (socket.bufferedAmount > maxSocketBufferedBytes) {
      closeSlowClient(socket)
      return false
    }
    socket.send(JSON.stringify(event), error => {
      if (subscription.closed) return
      if (error) {
        handleSendFailure(socket, subscription)
        return
      }
      totalEventsBroadcast += 1
    })
    return true
  }

  function publishMatchEvent(event) {
    if (!event || !MATCH_EVENT_TYPES.has(event.type)
      || !MATCH_ID_PATTERN.test(event.matchId || '')) {
      throw new TypeError('Only supported match events with a valid matchId can be broadcast')
    }
    const clients = matches.get(event.matchId)
    if (!clients) return true
    const serializedSize = Buffer.byteLength(JSON.stringify(event))
    for (const socket of clients) {
      const subscription = subscriptions.get(socket)
      if (!subscription || subscription.closed) continue
      if (subscription.replaying) {
        if (subscription.bufferedAuxiliary.length >= MAX_BUFFERED_AUXILIARY_EVENTS
          || subscription.bufferedAuxiliaryBytes + serializedSize > MAX_BUFFERED_BYTES) {
          closeSlowClient(socket)
          continue
        }
        subscription.bufferedAuxiliary.push(event)
        subscription.bufferedAuxiliaryBytes += serializedSize
      } else {
        sendMatchEvent(socket, subscription, event)
      }
    }
    return true
  }

  function publishPersistedBall(ball) {
    if (!ball || !MATCH_ID_PATTERN.test(ball.matchId || '')
      || !Number.isSafeInteger(ball.seq) || ball.seq < 1) {
      throw new TypeError('Only persisted balls with a valid matchId and sequence can be broadcast')
    }

    const clients = matches.get(ball.matchId)
    if (!clients) return true

    const lastPublished = lastPublishedSequence.get(ball.matchId)
    if (lastPublished !== undefined && ball.seq <= lastPublished) return false
    lastPublishedSequence.set(ball.matchId, ball.seq)

    const event = eventFromBall(ball)
    for (const socket of clients) {
      const subscription = subscriptions.get(socket)
      if (!subscription || subscription.closed) continue
      if (subscription.replaying) {
        if (!subscription.buffered.has(event.seq)) {
          subscription.buffered.set(event.seq, event)
          subscription.bufferedBytes += Buffer.byteLength(JSON.stringify(event))
        }
        if (subscription.buffered.size > maxBufferedEvents || subscription.bufferedBytes > MAX_BUFFERED_BYTES) {
          closeSlowClient(socket)
        }
      } else {
        sendEvent(socket, subscription, event)
      }
    }
    return true
  }

  async function replayAndStart(socket, subscription) {
    const match = await findMatch(subscription.matchId)
    if (!match) {
      socket.close(1008, 'Match is no longer available')
      return
    }
    const through = match.lastBallSeq
    let cursor = subscription.lastSentSequence

    while (cursor < through) {
      const page = await findBalls(subscription.matchId, cursor, through, REPLAY_PAGE_SIZE)
      if (!page.length) throw new Error('Persisted ball replay ended before the match sequence')
      for (const ball of page) {
        if (ball.seq !== cursor + 1) throw new Error('Persisted ball replay contains a sequence gap')
        const event = eventFromBall(ball)
        if (!sendEvent(socket, subscription, event)) return
        cursor = ball.seq
      }
      if (page.length < REPLAY_PAGE_SIZE && cursor < through) {
        throw new Error('Persisted ball replay is incomplete')
      }
    }

    const buffered = [...subscription.buffered.values()].sort((a, b) => a.seq - b.seq)
    subscription.buffered.clear()
    subscription.bufferedBytes = 0
    for (const event of buffered) {
      if (!sendEvent(socket, subscription, event)) return
    }
    const bufferedAuxiliary = subscription.bufferedAuxiliary
    subscription.bufferedAuxiliary = []
    subscription.bufferedAuxiliaryBytes = 0
    for (const event of bufferedAuxiliary) {
      if (!sendMatchEvent(socket, subscription, event)) return
    }
    subscription.replaying = false
  }

  server.on('upgrade', async (request, socket, head) => {
    let url
    try {
      url = new URL(request.url, 'http://localhost')
    } catch {
      reject(socket, 400, 'Invalid WebSocket request')
      return
    }

    if (url.pathname !== '/ws') {
      reject(socket, 404, 'WebSocket endpoint not found')
      return
    }

    const origin = request.headers.origin
    if (origin && !allowedOrigins.includes(origin)) {
      reject(socket, 403, 'Origin is not allowed')
      return
    }

    const matchIds = url.searchParams.getAll('matchId')
    const sequences = url.searchParams.getAll('since')
    const matchId = matchIds[0]
    const sinceText = sequences[0] ?? '0'
    const since = Number(sinceText)
    if (matchIds.length !== 1 || !MATCH_ID_PATTERN.test(matchId || '')
      || sequences.length > 1 || !/^\d+$/.test(sinceText)
      || !Number.isSafeInteger(since) || since < 0) {
      reject(socket, 400, 'matchId and since must be valid')
      return
    }

    let match
    try {
      match = await findMatch(matchId)
    } catch (error) {
      logger.error(`WebSocket subscription lookup failed (${error.name || 'Error'}).`)
      reject(socket, 503, 'Match data is temporarily unavailable')
      return
    }
    if (!match) {
      reject(socket, 404, 'Match not found')
      return
    }

    wss.handleUpgrade(request, socket, head, client => {
      const subscription = {
        matchId,
        lastSentSequence: since,
        replaying: true,
        buffered: new Map(),
        bufferedBytes: 0,
        bufferedAuxiliary: [],
        bufferedAuxiliaryBytes: 0,
        closed: false,
        isAlive: true,
      }
      subscriptions.set(client, subscription)
      if (!matches.has(matchId)) matches.set(matchId, new Set())
      matches.get(matchId).add(client)
      client.on('pong', () => { subscription.isAlive = true })
      client.on('message', () => client.close(1008, 'This connection is read-only'))
      client.on('error', error => logger.error(`WebSocket connection error (${error.name || 'Error'}).`))
      client.on('close', () => removeSubscription(client))
      replayAndStart(client, subscription).catch(error => {
        logger.error(`WebSocket replay failed (${error.name || 'Error'}).`)
        if (client.readyState === WebSocket.OPEN) client.close(1011, 'Unable to replay match events')
      })
    })
  })

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const subscription = subscriptions.get(client)
      if (!subscription || client.readyState !== WebSocket.OPEN) continue
      if (!subscription.isAlive) {
        client.terminate()
        continue
      }
      subscription.isAlive = false
      client.ping()
    }
  }, heartbeatIntervalMs)
  heartbeat.unref?.()

  wss.on('error', error => logger.error(`WebSocket server error (${error.name || 'Error'}).`))
  wss.publishPersistedBall = publishPersistedBall
  wss.publishMatchEvent = publishMatchEvent
  wss.getActiveConnections = () => Object.fromEntries(
    [...matches.entries()].map(([matchId, clients]) => [matchId, clients.size]),
  )
  wss.getMetrics = () => ({
    connectedClients: wss.clients.size,
    activeMatchConnections: wss.getActiveConnections(),
    failedConnections,
    totalEventsBroadcast,
    averageSendLatencyMs: completedSends ? Number((totalSendLatencyMs / completedSends).toFixed(2)) : 0,
  })
  activeWebSocketServer = wss
  wss.on('close', () => {
    clearInterval(heartbeat)
    if (activeWebSocketServer === wss) activeWebSocketServer = null
  })
  return wss
}

export function publishMatchEvent(event) {
  if (!activeWebSocketServer) return false
  return activeWebSocketServer.publishMatchEvent(event)
}

export function getWebSocketMetrics() {
  return activeWebSocketServer?.getMetrics() || {
    connectedClients: 0,
    activeMatchConnections: {},
    failedConnections: 0,
    totalEventsBroadcast: 0,
    averageSendLatencyMs: 0,
  }
}

export async function closeWebSocketServer(wss, server) {
  for (const client of wss.clients) client.terminate()
  if (!server.listening) {
    wss.close()
    return
  }
  await new Promise(resolve => wss.close(resolve))
}
