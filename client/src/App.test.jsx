// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Landing } from './App.jsx'

const { matchServiceMock } = vi.hoisted(() => ({
  matchServiceMock: {
    list: vi.fn(),
    history: vi.fn(),
    balls: vi.fn(),
  },
}))

vi.mock('./services/matchService.js', () => ({ matchService: matchServiceMock }))
vi.mock('./hooks/useAuth.js', () => ({ default: () => ({ user: null, logout: vi.fn() }) }))

const liveMatch = {
  matchId: 'demo',
  title: 'India vs Australia',
  status: 'live',
  teamA: 'India',
  teamB: 'Australia',
  battingTeam: 'India',
  bowlingTeam: 'Australia',
  totalRuns: 42,
  totalWickets: 1,
  currentInnings: 1,
  legalBalls: 30,
  lastBallSeq: 1,
  overs: '5.0',
  runRate: 8.4,
  venue: 'Krikbuzz Ground',
}

function LocationOutput() {
  const { pathname, search } = useLocation()
  return <span data-testid="location">{pathname}{search}</span>
}

beforeEach(() => {
  localStorage.clear()
  matchServiceMock.list.mockResolvedValue([
    liveMatch,
    {
      ...liveMatch,
      matchId: 'upcoming-1',
      teamA: 'New Zealand',
      teamB: 'South Africa',
      battingTeam: null,
      bowlingTeam: null,
      status: 'upcoming',
      scheduledAt: null,
    },
  ])
  matchServiceMock.history.mockResolvedValue([{
    match: { ...liveMatch, matchId: 'completed-1', title: 'Past final', status: 'completed' },
    result: 'India won',
    innings: [],
  }])
  matchServiceMock.balls.mockResolvedValue([{
    seq: 1,
    innings: 1,
    overNumber: 0,
    ballNumber: 1,
    totalRuns: 4,
    wicket: false,
    commentary: 'Four runs through cover!',
  }])
})

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-theme')
})

it('shows backend-derived match sections and avoids invented schedules or fan totals', async () => {
  render(<MemoryRouter><Landing /><LocationOutput /></MemoryRouter>)

  await screen.findByText('Live Match Centre')
  expect(screen.getAllByText('India vs Australia').length).toBeGreaterThan(0)
  expect(screen.getByText('New Zealand')).toBeTruthy()
  expect(screen.getByText('South Africa')).toBeTruthy()
  expect(screen.getAllByText('42/1').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Schedule not announced').length).toBeGreaterThan(0)
  expect(screen.getByText('Active Fans')).toBeTruthy()
  expect(screen.queryByText(/1M\+|500\+/)).toBeNull()
  expect(screen.getByText('Four runs through cover!')).toBeTruthy()
  expect(screen.getAllByText('Run rate').length).toBeGreaterThan(0)
  expect(screen.getByRole('link', { name: /Match History/ })).toBeTruthy()
  fireEvent.click(screen.getByText('More from Krikbuzz'))
  expect(screen.getByRole('heading', { name: 'More than a score.' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Great matches stay with you.' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Be part of every moment.' })).toBeTruthy()
})

it('supports search, theme switching, mobile navigation, and signup/login callbacks', async () => {
  const onJoin = vi.fn()
  const onOpenDashboard = vi.fn()
  render(
    <MemoryRouter>
      <Landing onJoin={onJoin} onOpenDashboard={onOpenDashboard} />
      <LocationOutput />
    </MemoryRouter>,
  )

  await waitFor(() => expect(matchServiceMock.list).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'Search matches' }))
  fireEvent.change(screen.getByLabelText('Search matches'), { target: { value: 'India' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit match search' }))
  expect(screen.getByTestId('location').textContent).toBe('/matches?q=India')

  fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
  expect(screen.getByRole('button', { name: 'Close navigation' }).getAttribute('aria-expanded')).toBe('true')

  fireEvent.click(screen.getAllByRole('button', { name: 'Join Krikbuzz' })[0])
  expect(onJoin).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(onOpenDashboard).toHaveBeenCalledOnce()
})
