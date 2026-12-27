import { useEffect, useRef, useState } from 'react'
import { API_BASE_URL } from '../utils/constants.js'

export const MATCH_CONNECTION_STATES = Object.freeze({
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  RECONNECTING: 'RECONNECTING',
  DISCONNECTED: 'DISCONNECTED',
  ERROR: 'ERROR',
})

const INITIAL_RETRY_MS = 500
const MAX_RETRY_MS = 15000

function webSocketUrl(matchId, since) {
  const apiUrl = new URL(API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost'), typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
  apiUrl.protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  apiUrl.pathname = '/ws'
  apiUrl.search = new URLSearchParams({ matchId, since: String(since) }).toString()
  return apiUrl.toString()
}

function validBallEvent(event, matchId) {
  return event?.type === 'ball'
    && event.matchId === matchId
    && Number.isSafeInteger(event.seq)
    && event.seq > 0
    && Number.isSafeInteger(event.innings)
    && Number.isSafeInteger(event.overNumber)
    && Number.isSafeInteger(event.ballNumber)
    && Number.isSafeInteger(event.runs)
    && Number.isSafeInteger(event.totalRuns)
    && typeof event.wicket === 'boolean'
    && typeof event.commentary === 'string'
}

const MATCH_EVENT_TYPES = new Set([
  'chat',
  'prediction_locked',
  'prediction_result',
  'leaderboard_update',
  'ai_commentary',
  'ai_summary',
])

function validMatchEvent(event, matchId) {
  return MATCH_EVENT_TYPES.has(event?.type) && event.matchId === matchId
}

export default function useMatchWebSocket(matchId, onBall, initialSequence = 0, onEvent) {
  const [connectionStatus, setConnectionStatus] = useState({
    matchId,
    state: matchId ? MATCH_CONNECTION_STATES.CONNECTING : MATCH_CONNECTION_STATES.DISCONNECTED,
  })
  const [receivedSequence, setReceivedSequence] = useState({ matchId, seq: initialSequence })
  const socketRef = useRef(null)
  const callbackRef = useRef(onBall)
  const eventCallbackRef = useRef(onEvent)
  const lastSequenceRef = useRef(initialSequence)
  const initialSequenceRef = useRef(initialSequence)
  const sequenceMatchRef = useRef(null)
  const retryTimerRef = useRef(null)
  const retryAttemptRef = useRef(0)

  useEffect(() => {
    callbackRef.current = onBall
  })

  useEffect(() => {
    eventCallbackRef.current = onEvent
  })

  useEffect(() => {
    initialSequenceRef.current = initialSequence
    if (Number.isSafeInteger(initialSequence) && initialSequence > lastSequenceRef.current) {
      lastSequenceRef.current = initialSequence
    }
  }, [initialSequence])

  useEffect(() => {
    if (!matchId) {
      return undefined
    }

    if (sequenceMatchRef.current !== matchId) {
      sequenceMatchRef.current = matchId
      lastSequenceRef.current = Number.isSafeInteger(initialSequenceRef.current) ? initialSequenceRef.current : 0
    }

    let active = true
    const updateConnectionState = state => setConnectionStatus({ matchId, state })

    const scheduleReconnect = () => {
      if (!active || retryTimerRef.current) return
      const delay = Math.min(INITIAL_RETRY_MS * (2 ** retryAttemptRef.current), MAX_RETRY_MS)
      retryAttemptRef.current += 1
      updateConnectionState(MATCH_CONNECTION_STATES.RECONNECTING)
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null
        connect()
      }, delay)
    }

    const connect = () => {
      if (!active) return
      let socket
      try {
        socket = new WebSocket(webSocketUrl(matchId, lastSequenceRef.current))
      } catch {
        updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
        scheduleReconnect()
        return
      }
      socketRef.current = socket

      socket.onopen = () => {
        if (!active || socketRef.current !== socket) return
        retryAttemptRef.current = 0
        updateConnectionState(MATCH_CONNECTION_STATES.CONNECTED)
      }
      socket.onmessage = message => {
        if (!active || socketRef.current !== socket) return
        let event
        try {
          event = JSON.parse(message.data)
        } catch {
          updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
          socket.close(1002, 'Invalid event')
          return
        }
        if (event?.type !== 'ball') {
          if (!validMatchEvent(event, matchId)) {
            updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
            socket.close(1002, 'Invalid event')
            return
          }
          try {
            eventCallbackRef.current?.(event)
          } catch {
            updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
            socket.close(1011, 'Event processing failed')
          }
          return
        }
        if (!validBallEvent(event, matchId)) {
          updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
          socket.close(1002, 'Invalid event')
          return
        }
        if (event.seq <= lastSequenceRef.current) return
        if (event.seq !== lastSequenceRef.current + 1) {
          socket.close(4000, 'Sequence gap; resume replay')
          return
        }
        try {
          callbackRef.current?.(event)
          lastSequenceRef.current = event.seq
          setReceivedSequence({ matchId, seq: event.seq })
        } catch {
          updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
          socket.close(1011, 'Event processing failed')
        }
      }
      socket.onerror = () => {
        if (active && socketRef.current === socket) updateConnectionState(MATCH_CONNECTION_STATES.ERROR)
      }
      socket.onclose = () => {
        if (!active || socketRef.current !== socket) return
        socketRef.current = null
        scheduleReconnect()
      }
    }

    connect()
    return () => {
      active = false
      window.clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
      const socket = socketRef.current
      socketRef.current = null
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Dashboard closed')
    }
  }, [matchId])

  const connectionState = connectionStatus.matchId === matchId
    ? connectionStatus.state
    : matchId ? MATCH_CONNECTION_STATES.CONNECTING : MATCH_CONNECTION_STATES.DISCONNECTED
  const lastSequence = receivedSequence.matchId === matchId
    ? Math.max(receivedSequence.seq, initialSequence)
    : initialSequence
  return { connectionState, lastSequence }
}
