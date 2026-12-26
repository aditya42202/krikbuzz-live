// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MatchDayFour from './MatchDayFour.jsx'

const mocks = vi.hoisted(() => ({
  user: { id: 'fan1', role: 'fan', name: 'Fan One' },
  list: vi.fn(),
  myPredictions: vi.fn(),
  leaderboard: vi.fn(),
  myLeaderboardRank: vi.fn(),
  chat: vi.fn(),
  predict: vi.fn(),
  sendChat: vi.fn(),
}))

vi.mock('../../hooks/useAuth.js', () => ({ default: () => ({ user: mocks.user }) }))
vi.mock('../../hooks/useMatchWebSocket.js', () => ({
  MATCH_CONNECTION_STATES: { CONNECTED: 'CONNECTED' },
  default: () => ({ connectionState: 'CONNECTED', lastSequence: 0 }),
}))
vi.mock('../../services/matchService.js', () => ({
  matchService: {
    list: mocks.list,
    myPredictions: mocks.myPredictions,
    leaderboard: mocks.leaderboard,
    myLeaderboardRank: mocks.myLeaderboardRank,
    chat: mocks.chat,
    predict: mocks.predict,
    sendChat: mocks.sendChat,
  },
}))

const openWindow = {
  current: null,
  currentInnings: 1,
  upcomingOver: 4,
  isOpen: true,
  predictions: [],
}

describe('MatchDayFour', () => {
  beforeEach(() => {
    mocks.user = { id: 'fan1', role: 'fan', name: 'Fan One' }
    mocks.list.mockResolvedValue([{ matchId: 'demo', title: 'India vs Australia', status: 'live', currentInnings: 1, currentOver: 4 }])
    mocks.myPredictions.mockResolvedValue(openWindow)
    mocks.leaderboard.mockResolvedValue({
      total: 1,
      leaderboard: [{ rank: 1, userId: 'fan1', name: 'Fan One', points: 10, exactPredictions: 1, accuracy: 100, totalPredictions: 1 }],
    })
    mocks.myLeaderboardRank.mockResolvedValue(1)
    mocks.chat.mockResolvedValue({ messages: [], nextCursor: null })
    mocks.predict.mockResolvedValue({ bucket: '6-10' })
    mocks.sendChat.mockResolvedValue({ id: 'msg-1', userId: 'fan1', name: 'Fan One', text: 'Great over!', createdAt: new Date().toISOString() })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows the upcoming prediction window and submits the selected bucket', async () => {
    render(<MatchDayFour matchId="demo" />)
    expect(await screen.findByText('PREDICTIONS OPEN')).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /6-10/ })) })
    expect(mocks.predict).toHaveBeenCalledWith('demo', { innings: 1, over: 4, bucket: '6-10' })
    expect(await screen.findByText('Prediction submitted. It cannot be changed.')).toBeTruthy()
  })

  it('renders leaderboard data from the API', async () => {
    render(<MatchDayFour matchId="demo" />)
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: 'Leaderboard' })) })
    expect(await screen.findByText('Fan One')).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()
    expect(mocks.leaderboard).toHaveBeenCalledWith('demo', { limit: 100 })
    expect(mocks.myLeaderboardRank).toHaveBeenCalledWith('demo')
  })

  it('sends chat messages and shows the live message from persisted response', async () => {
    render(<MatchDayFour matchId="demo" />)
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: 'Fan chat' })) })
    const input = await screen.findByLabelText('Write a match chat message')
    fireEvent.change(input, { target: { value: 'Great over!' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send message' })) })
    await waitFor(() => expect(mocks.sendChat).toHaveBeenCalledWith('demo', 'Great over!'))
    expect(await screen.findByText('Great over!')).toBeTruthy()
  })
})
