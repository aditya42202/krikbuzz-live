// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from './Dashboard.jsx'

const { matchServiceMock } = vi.hoisted(() => ({
  matchServiceMock: {
    list: vi.fn(),
    players: vi.fn(),
    scorecard: vi.fn(),
    overs: vi.fn(),
    timeline: vi.fn(),
  },
}))

vi.mock('../services/matchService.js', () => ({ matchService: matchServiceMock }))
vi.mock('../hooks/useAuth.js', () => ({
  default: () => ({ user: { name: 'Fan' }, logout: vi.fn() }),
}))
vi.mock('../components/layout/MatchDayFour.jsx', () => ({
  default: ({ matchId, initialTab }) => (
    <section data-testid="dashboard-fan-features" data-match-id={matchId} data-initial-tab={initialTab} />
  ),
}))

const sockets = []

class MockWebSocket {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3

  constructor(url) {
    this.url = url
    this.readyState = MockWebSocket.CONNECTING
    sockets.push(this)
  }

  open() {
    this.readyState = MockWebSocket.OPEN
    this.onopen?.()
  }

  receive(event) {
    this.onmessage?.({ data: JSON.stringify(event) })
  }

  close() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }
}

const demoMatch = {
  matchId: 'demo',
  title: 'India vs Australia',
  status: 'live',
  battingTeam: 'India',
  bowlingTeam: 'Australia',
  totalRuns: 0,
  totalWickets: 0,
  currentInnings: 1,
  currentOver: 0,
  currentBall: 0,
  legalBalls: 0,
  overs: '0.0',
  runRate: 0,
  extras: 0,
  lastBallSeq: 0,
  totalOvers: 20,
  venue: 'Demo Ground',
}

beforeEach(() => {
  sockets.length = 0
  localStorage.clear()
  vi.stubGlobal('WebSocket', MockWebSocket)
  matchServiceMock.list.mockResolvedValue([demoMatch])
  matchServiceMock.players.mockResolvedValue({
    batters: [], target: null, requiredRunRate: null, partnershipRuns: 0, partnershipBalls: 0,
  })
  matchServiceMock.scorecard.mockResolvedValue({ innings: [] })
  matchServiceMock.overs.mockResolvedValue([])
  matchServiceMock.timeline.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('updates the displayed score and feed from WebSocket events without duplicates', async () => {
  render(<MemoryRouter><Dashboard /></MemoryRouter>)

  await waitFor(() => {
    const fanFeatures = screen.getByTestId('dashboard-fan-features')
    expect(fanFeatures.getAttribute('data-match-id')).toBe('demo')
    expect(fanFeatures.getAttribute('data-initial-tab')).toBe('chat')
  })
  await waitFor(() => expect(sockets).toHaveLength(1))
  expect(screen.getByText('CONNECTING')).toBeTruthy()
  act(() => sockets[0].open())
  expect(document.querySelector('.connection-indicator').textContent.trim()).toBe('LIVE')

  const event = {
    type: 'ball',
    seq: 1,
    matchId: 'demo',
    innings: 1,
    overNumber: 0,
    ballNumber: 1,
    runs: 4,
    totalRuns: 4,
    wicket: false,
    commentary: 'Four runs!',
  }
  act(() => {
    sockets[0].receive(event)
    sockets[0].receive(event)
  })

  await waitFor(() => {
    expect(document.querySelector('.live-score-main strong').textContent).toBe('4/0')
    expect(document.querySelector('.live-score-main > span').textContent).toBe('(0.1 Overs)')
    expect(screen.getAllByText('Four runs!').length).toBeGreaterThan(0)
  })
})
