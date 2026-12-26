import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createApp } from '../app.js'
import Ball from '../models/Ball.js'
import Innings from '../models/Innings.js'
import Match from '../models/Match.js'
import User from '../models/User.js'
import { signAccessToken } from '../utils/jwt.js'

const demoMatch = {
  matchId: 'demo-api-test',
  title: 'Home vs Away',
  status: 'completed',
  currentInnings: 1,
  teamA: 'Home',
  teamB: 'Away',
  battingTeam: 'Home',
  bowlingTeam: 'Away',
  totalOvers: 1,
  totalRuns: 7,
  totalWickets: 1,
  overs: '0.4',
  legalBalls: 4,
  runRate: 10.5,
  lastBallSeq: 5,
  venue: 'Test ground',
  updatedAt: new Date(),
}

const demoInnings = [{
  matchId: demoMatch.matchId,
  inningsNumber: 1,
  battingTeam: 'Home',
  bowlingTeam: 'Away',
  status: 'completed',
  totalRuns: 7,
  wickets: 1,
  legalBalls: 4,
  overs: '0.4',
  runRate: 10.5,
  extras: 2,
  oversLimit: 1,
  targetRuns: 0,
  currentStriker: 'A',
  currentNonStriker: 'B',
}]

const demoBalls = [
  { _id: 'ball1', __v: 0, matchId: demoMatch.matchId, innings: 1, seq: 1, overNumber: 0, ballNumber: 1, batsman: 'A', bowler: 'X', runs: 4, extras: 0, extraType: '', totalRuns: 4, wicket: false, isLegalDelivery: true, commentary: 'Four', timestamp: new Date(1) },
  { _id: 'ball2', __v: 0, matchId: demoMatch.matchId, innings: 1, seq: 2, overNumber: 0, ballNumber: 2, batsman: 'A', bowler: 'X', runs: 1, extras: 0, extraType: '', totalRuns: 1, wicket: false, isLegalDelivery: true, commentary: 'Single', timestamp: new Date(2) },
  { _id: 'ball3', __v: 0, matchId: demoMatch.matchId, innings: 1, seq: 3, overNumber: 0, ballNumber: 3, batsman: 'B', bowler: 'X', runs: 0, extras: 1, extraType: 'leg-bye', totalRuns: 1, wicket: false, isLegalDelivery: true, commentary: 'Leg bye', timestamp: new Date(3) },
  { _id: 'ball4', __v: 0, matchId: demoMatch.matchId, innings: 1, seq: 4, overNumber: 0, ballNumber: 4, batsman: 'B', bowler: 'X', runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, wicket: false, isLegalDelivery: false, commentary: 'Wide', timestamp: new Date(4) },
  { _id: 'ball5', __v: 0, matchId: demoMatch.matchId, innings: 1, seq: 5, overNumber: 0, ballNumber: 5, batsman: 'B', bowler: 'X', runs: 0, extras: 0, extraType: '', totalRuns: 0, wicket: true, wicketType: 'bowled', dismissedBatsman: 'B', isLegalDelivery: true, commentary: 'Wicket', timestamp: new Date(5) },
]

function query(value) {
  return {
    sort() { return this },
    select() { return this },
    limit() { return this },
    lean() { return Promise.resolve(value) },
  }
}

async function withModelStubs(run) {
  const methods = [
    [Match, 'findOne'], [Match, 'find'], [Match, 'countDocuments'],
    [Innings, 'find'], [Innings, 'findOne'],
    [Ball, 'find'], [Ball, 'findOne'], [Ball, 'countDocuments'],
    [User, 'findById'], [User, 'find'], [User, 'countDocuments'], [User, 'findByIdAndUpdate'],
  ]
  const originals = methods.map(([model, method]) => [model, method, model[method]])
  const previousSecret = process.env.JWT_SECRET
  let currentRole = 'admin'
  let lastUserFilter
  process.env.JWT_SECRET = 'api-test-secret'

  Match.findOne = () => query(demoMatch)
  Match.find = filter => query(filter?.status === 'completed' ? [demoMatch] : [demoMatch])
  Match.countDocuments = () => Promise.resolve(1)
  Innings.find = () => query(demoInnings)
  Innings.findOne = () => query(demoInnings[0])
  Ball.find = filter => query(demoBalls.filter(ball => (
    (!filter?.matchId || ball.matchId === filter.matchId)
      && (!filter?.seq || ball.seq > filter.seq.$gt)
  )))
  Ball.findOne = () => query(demoBalls[demoBalls.length - 1])
  Ball.countDocuments = () => Promise.resolve(demoBalls.length)
  User.findById = id => Promise.resolve({ _id: id, role: currentRole, isActive: true })
  User.find = filter => {
    lastUserFilter = filter
    return query([{ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Test User', email: 'fan@example.test', role: 'fan', isActive: true, createdAt: new Date() }])
  }
  User.countDocuments = () => Promise.resolve(1)
  User.findByIdAndUpdate = id => query({ _id: id, name: 'Test User', email: 'fan@example.test', role: 'fan', isActive: false, createdAt: new Date() })

  const server = http.createServer(createApp())
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await run(
      `http://127.0.0.1:${server.address().port}`,
      role => { currentRole = role },
      () => lastUserFilter,
    )
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    for (const [model, method, original] of originals) model[method] = original
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
}

function adminToken(role = 'admin') {
  return signAccessToken({ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role }, process.env.JWT_SECRET)
}

test('match analytics endpoints return scorecard, players, overs, timeline, and history', async () => {
  await withModelStubs(async baseUrl => {
    const endpoints = [
      ['/analytics', 'analytics'],
      ['/scorecard', 'scorecard'],
      ['/players', 'statistics'],
      ['/overs', 'overs'],
      ['/timeline', 'events'],
    ]
    for (const [path, field] of endpoints) {
      const response = await fetch(`${baseUrl}/api/matches/${demoMatch.matchId}${path}`)
      assert.equal(response.status, 200, path)
      assert.ok(field in await response.json(), path)
    }

    const historyResponse = await fetch(`${baseUrl}/api/matches/history`)
    assert.equal(historyResponse.status, 200)
    assert.equal((await historyResponse.json()).matches[0].result, 'Result unavailable')

    const ballsResponse = await fetch(`${baseUrl}/api/matches/${demoMatch.matchId}/balls?since=2`)
    assert.equal(ballsResponse.status, 200)
    assert.deepEqual((await ballsResponse.json()).balls.map(ball => ball.seq), [3, 4, 5])
  })
})

test('administrator monitoring and user controls require admin role and return live backend data', async () => {
  await withModelStubs(async (baseUrl, setRole, getUserFilter) => {
    const token = adminToken()
    const headers = { Authorization: `Bearer ${token}` }
    const monitoring = await fetch(`${baseUrl}/api/admin/monitoring`, { headers })
    assert.equal(monitoring.status, 200)
    const dashboard = await monitoring.json()
    assert.equal(dashboard.statistics.totalBalls, demoBalls.length)
    assert.equal(dashboard.lastGeneratedBall.sequence, 5)

    const users = await fetch(`${baseUrl}/api/admin/users`, { headers })
    assert.equal(users.status, 200)
    assert.equal((await users.json()).users[0].email, 'fan@example.test')

    const filteredUsers = await fetch(`${baseUrl}/api/admin/users?q=fan.%2B&role=fan&status=active`, { headers })
    assert.equal(filteredUsers.status, 200)
    const filter = getUserFilter()
    assert.equal(filter.role, 'fan')
    assert.equal(filter.isActive, true)
    assert.equal(filter.$or[0].name.$regex, 'fan\\.\\+')

    const invalidFilter = await fetch(`${baseUrl}/api/admin/users?role=superuser`, { headers })
    assert.equal(invalidFilter.status, 400)

    const update = await fetch(`${baseUrl}/api/admin/users/bbbbbbbbbbbbbbbbbbbbbbbb/status`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    })
    assert.equal(update.status, 200)
    assert.equal((await update.json()).user.isActive, false)

    setRole('fan')
    const fanToken = adminToken('fan')
    const forbidden = await fetch(`${baseUrl}/api/admin/monitoring`, {
      headers: { Authorization: `Bearer ${fanToken}` },
    })
    assert.equal(forbidden.status, 403)
  })
})
