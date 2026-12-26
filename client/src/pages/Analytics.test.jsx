// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Analytics from './Analytics.jsx'

const { matchServiceMock } = vi.hoisted(() => ({
  matchServiceMock: {
    list: vi.fn(),
    analytics: vi.fn(),
  },
}))

vi.mock('../services/matchService.js', () => ({ matchService: matchServiceMock }))
vi.mock('../hooks/useAuth.js', () => ({ default: () => ({ user: null }) }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('renders data-derived charts and clearly reports unavailable shot directions', async () => {
  matchServiceMock.list.mockResolvedValue([{ matchId: 'demo', title: 'Home vs Away', status: 'live' }])
  matchServiceMock.analytics.mockResolvedValue({
    manhattan: [{ innings: 1, battingTeam: 'Home', overs: [{ overNumber: 0, runs: 7, wickets: 1 }] }],
    worm: [{ innings: 1, battingTeam: 'Home', points: [{ over: 0, runs: 0 }, { over: 1, runs: 7 }] }],
    partnerships: [{
      innings: 1,
      battingTeam: 'Home',
      batters: ['A', 'B'],
      runs: 7,
      balls: 4,
      durationSeconds: 30,
      wicketEnded: 1,
      dismissedBatter: 'B',
    }],
    fallOfWickets: [{ innings: 1, battingTeam: 'Home', wickets: [{ seq: 5, wicket: 1, score: 7, batter: 'B', over: '0.5' }] }],
    runRate: { current: 7, required: null, projectedScore: 140, target: null, targetProgress: null },
    wagonWheel: { available: false, reason: 'Shot direction was not saved.', directions: [] },
  })

  render(<MemoryRouter><Analytics /></MemoryRouter>)
  expect(await screen.findByText('Runs by over')).toBeTruthy()
  expect(screen.getByText('7 runs')).toBeTruthy()
  expect(screen.getByText('Shot directions unavailable')).toBeTruthy()
  expect(screen.getByText('Shot direction was not saved.')).toBeTruthy()
  expect(screen.getByText('1-7')).toBeTruthy()
})

it('shows an honest empty state when the API has no match data', async () => {
  matchServiceMock.list.mockResolvedValue([])
  render(<MemoryRouter><Analytics /></MemoryRouter>)
  expect(await screen.findByText('No match data to analyze')).toBeTruthy()
  expect(matchServiceMock.analytics).not.toHaveBeenCalled()
})
