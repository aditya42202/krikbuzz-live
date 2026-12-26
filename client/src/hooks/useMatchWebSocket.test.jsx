// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useState } from 'react'
import useMatchWebSocket from './useMatchWebSocket.js'

const sockets = []

class MockWebSocket {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3

  constructor(url) {
    this.url = url
    this.readyState = MockWebSocket.CONNECTING
    this.closeCode = null
    sockets.push(this)
  }

  open() {
    this.readyState = MockWebSocket.OPEN
    this.onopen?.()
  }

  receive(event) {
    this.onmessage?.({ data: JSON.stringify(event) })
  }

  disconnect() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }

  close(code) {
    this.closeCode = code
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }
}

function HookProbe({ matchId = 'demo', initialSequence = 0 }) {
  const [events, setEvents] = useState([])
  const [matchEvents, setMatchEvents] = useState([])
  const { connectionState, lastSequence } = useMatchWebSocket(
    matchId,
    event => setEvents(previous => [...previous, event]),
    initialSequence,
    event => setMatchEvents(previous => [...previous, event]),
  )
  return (
    <div>
      <span data-testid="state">{connectionState}</span>
      <span data-testid="sequence">{lastSequence}</span>
      <span data-testid="events">{events.length}</span>
      <span data-testid="match-events">{matchEvents.length}</span>
    </div>
  )
}

function ballEvent(seq, matchId = 'demo') {
  return {
    type: 'ball',
    seq,
    matchId,
    innings: 1,
    overNumber: 0,
    ballNumber: seq,
    runs: 4,
    totalRuns: 4,
    wicket: false,
    commentary: 'Four runs!',
  }
}

describe('useMatchWebSocket', () => {
  beforeEach(() => {
    sockets.length = 0
    vi.stubGlobal('WebSocket', MockWebSocket)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reports the connection state and processes each ordered event once', () => {
    render(<HookProbe initialSequence={100} />)
    expect(screen.getByTestId('state').textContent).toBe('CONNECTING')
    expect(sockets[0].url).toContain('matchId=demo&since=100')

    act(() => sockets[0].open())
    expect(screen.getByTestId('state').textContent).toBe('CONNECTED')

    act(() => {
      sockets[0].receive(ballEvent(101))
      sockets[0].receive(ballEvent(101))
    })
    expect(screen.getByTestId('events').textContent).toBe('1')
    expect(screen.getByTestId('sequence').textContent).toBe('101')
  })

  it('handles auxiliary match events without consuming ball sequence numbers', () => {
    render(<HookProbe initialSequence={12} />)
    act(() => sockets[0].open())
    act(() => {
      sockets[0].receive({ type: 'chat', matchId: 'demo', message: { id: 'm1' } })
      sockets[0].receive({ type: 'ai_commentary', matchId: 'demo', seq: 12, commentary: 'A grounded line.' })
      sockets[0].receive({ type: 'ai_summary', matchId: 'demo', innings: 1, highlights: [] })
      sockets[0].receive(ballEvent(13))
    })
    expect(screen.getByTestId('match-events').textContent).toBe('3')
    expect(screen.getByTestId('events').textContent).toBe('1')
    expect(screen.getByTestId('sequence').textContent).toBe('13')
    expect(sockets[0].closeCode).toBe(null)
  })

  it('reconnects with capped-backoff scheduling and resumes at its last sequence', () => {
    vi.useFakeTimers()
    render(<HookProbe initialSequence={8} />)
    act(() => sockets[0].open())
    act(() => sockets[0].receive(ballEvent(9)))
    act(() => sockets[0].disconnect())

    expect(screen.getByTestId('state').textContent).toBe('RECONNECTING')
    act(() => vi.advanceTimersByTime(499))
    expect(sockets).toHaveLength(1)
    act(() => vi.advanceTimersByTime(1))
    expect(sockets).toHaveLength(2)
    expect(sockets[1].url).toContain('since=9')
    act(() => sockets[1].open())
    expect(screen.getByTestId('state').textContent).toBe('CONNECTED')
  })

  it('closes an open socket on unmount', () => {
    vi.useFakeTimers()
    const view = render(<HookProbe />)
    act(() => sockets[0].open())
    view.unmount()

    expect(sockets[0].closeCode).toBe(1000)
  })

  it('cancels a pending reconnect when unmounted', () => {
    vi.useFakeTimers()
    const view = render(<HookProbe />)
    act(() => sockets[0].open())
    act(() => sockets[0].disconnect())
    view.unmount()

    act(() => vi.runOnlyPendingTimers())
    expect(sockets).toHaveLength(1)
  })

  it('rejects a sequence gap and requests replay through reconnection', () => {
    vi.useFakeTimers()
    render(<HookProbe initialSequence={3} />)
    act(() => sockets[0].open())
    act(() => sockets[0].receive(ballEvent(5)))
    expect(sockets[0].closeCode).toBe(4000)
    expect(screen.getByTestId('events').textContent).toBe('0')
  })
})
