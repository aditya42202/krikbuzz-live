import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAdvancedAnalytics,
  buildMatchTimeline,
  buildPlayerStatistics,
  buildScorecard,
} from '../services/matchAnalytics.js'

const match = {
  matchId: 'demo',
  title: 'Home vs Away',
  status: 'live',
  currentInnings: 1,
}

const innings = [{
  inningsNumber: 1,
  battingTeam: 'Home',
  bowlingTeam: 'Away',
  status: 'in_progress',
  targetRuns: 0,
  totalRuns: 999,
  wickets: 9,
  legalBalls: 100,
  extras: 0,
  oversLimit: 20,
  currentStriker: 'A',
  currentNonStriker: 'B',
}]

const balls = [
  { innings: 1, seq: 1, overNumber: 0, ballNumber: 1, batsman: 'A', bowler: 'X', runs: 4, extras: 0, extraType: '', totalRuns: 4, wicket: false, isLegalDelivery: true, commentary: 'Four' },
  { innings: 1, seq: 2, overNumber: 0, ballNumber: 2, batsman: 'A', bowler: 'X', runs: 1, extras: 0, extraType: '', totalRuns: 1, wicket: false, isLegalDelivery: true, commentary: 'Single' },
  { innings: 1, seq: 3, overNumber: 0, ballNumber: 3, batsman: 'B', bowler: 'X', runs: 0, extras: 1, extraType: 'leg-bye', totalRuns: 1, wicket: false, isLegalDelivery: true, commentary: 'Leg bye' },
  { innings: 1, seq: 4, overNumber: 0, ballNumber: 4, batsman: 'B', bowler: 'X', runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, wicket: false, isLegalDelivery: false, commentary: 'Wide' },
  { innings: 1, seq: 5, overNumber: 0, ballNumber: 5, batsman: 'B', bowler: 'X', runs: 0, extras: 0, extraType: '', totalRuns: 0, wicket: true, wicketType: 'bowled', dismissedBatsman: 'B', isLegalDelivery: true, commentary: 'Wicket' },
]

test('scorecard derives totals and player figures from persisted deliveries', () => {
  const scorecard = buildScorecard(match, innings, balls).innings[0]
  assert.deepEqual(scorecard.totals, {
    runs: 7,
    wickets: 1,
    overs: '0.4',
    legalBalls: 4,
    runRate: 10.5,
    extras: 2,
    extrasByType: { wides: 1, noBalls: 0, byes: 0, legByes: 1, penalty: 0 },
  })

  test('advanced analytics aggregate persisted deliveries and mark missing shot directions unavailable', () => {
    const analytics = buildAdvancedAnalytics(match, innings, balls)
    assert.deepEqual(analytics.manhattan[0].overs, [{ overNumber: 0, runs: 7, wickets: 1 }])
    assert.equal(analytics.worm[0].points.at(-1).runs, 7)
    assert.deepEqual(analytics.partnerships.map(item => [
      item.runs, item.balls, item.wicketEnded, item.dismissedBatter,
    ]), [[7, 4, 1, 'B']])
    assert.equal(analytics.fallOfWickets[0].wickets[0].score, 7)
    assert.equal(analytics.runRate.current, 10.5)
    assert.equal(analytics.runRate.projectedScore, 210)
    assert.equal(analytics.wagonWheel.available, false)
    assert.deepEqual(analytics.wagonWheel.directions, [])
  })
  assert.deepEqual(scorecard.batting.map(player => [player.name, player.runs, player.balls, player.dismissal]), [
    ['A', 5, 2, 'not out'],
    ['B', 0, 2, 'bowled'],
  ])
  assert.deepEqual(scorecard.bowling[0], {
    name: 'X', overs: '0.4', legalBalls: 4, maidens: 0, runs: 6, wickets: 1, economy: 9,
  })
  assert.deepEqual(scorecard.fallOfWickets, [
    { wicket: 1, score: 7, batter: 'B', over: '0.5', seq: 5 },
  ])
})

test('player statistics, over summaries, and timeline reflect persisted balls', () => {
  const card = buildScorecard(match, innings, balls)
  const stats = buildPlayerStatistics(match, innings, balls)
  assert.equal(stats.batters[0].name, 'A')
  assert.equal(stats.batters[0].runs, 5)
  assert.equal(stats.partnershipRuns, 0)
  assert.equal(card.innings[0].overs[0].runs, 7)
  assert.equal(card.innings[0].overs[0].extras, 2)

  const timeline = buildMatchTimeline(match, innings, balls)
  assert.deepEqual(timeline.map(event => event.type), ['four', 'wicket'])
  assert.deepEqual(timeline.map(event => event.seq), [1, 5])
})

test('timeline retains completed-over, innings-transition, and match-completion events in sequence', () => {
  const firstInningsBalls = Array.from({ length: 6 }, (_, index) => ({
    innings: 1,
    seq: index + 1,
    overNumber: 0,
    ballNumber: index + 1,
    batsman: 'A',
    bowler: 'X',
    runs: 0,
    extras: 0,
    totalRuns: 0,
    wicket: false,
    isLegalDelivery: true,
    timestamp: new Date(index),
  }))
  const finalBall = {
    innings: 2,
    seq: 7,
    overNumber: 0,
    ballNumber: 1,
    batsman: 'C',
    bowler: 'Y',
    runs: 1,
    extras: 0,
    totalRuns: 1,
    wicket: false,
    isLegalDelivery: true,
    timestamp: new Date(7),
  }
  const completedInnings = [
    { inningsNumber: 1, totalRuns: 0, wickets: 10, status: 'completed' },
    { inningsNumber: 2, totalRuns: 1, wickets: 0, status: 'completed' },
  ]
  const timeline = buildMatchTimeline({ ...match, status: 'completed' }, completedInnings, [...firstInningsBalls, finalBall])
  assert.deepEqual(timeline.map(event => event.type), [
    'over_complete',
    'innings_complete',
    'innings_transition',
    'innings_complete',
    'match_complete',
  ])
  assert.deepEqual(timeline.map(event => event.seq), [6, 6, 7, 7, 7])
})
