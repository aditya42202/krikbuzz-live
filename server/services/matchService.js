import { randomUUID } from 'node:crypto'
import Match from '../models/Match.js'
import Innings from '../models/Innings.js'

function readOversLimit() {
  const configured = Number(process.env.DEMO_TOTAL_OVERS || 20)
  if (!Number.isInteger(configured) || configured < 1 || configured > 50) {
    throw new Error('DEMO_TOTAL_OVERS must be a whole number between 1 and 50')
  }
  return configured
}

function initialInnings(match, inningsNumber, lastProcessedSeq = 0, targetRuns = 0) {
  const battingFirst = inningsNumber === 1
    ? match.battingTeam
    : match.bowlingTeam
  const bowlingFirst = inningsNumber === 1
    ? match.bowlingTeam
    : match.battingTeam
  return {
    matchId: match.matchId,
    inningsNumber,
    battingTeam: battingFirst,
    bowlingTeam: bowlingFirst,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: 0,
    status: inningsNumber === match.currentInnings ? 'in_progress' : 'not_started',
    oversLimit: match.totalOvers,
    targetRuns,
    currentStriker: 'Batter 1',
    currentNonStriker: 'Batter 2',
    lastProcessedSeq,
  }
}

export async function initializeDemoMatch() {
  const activeDemo = await Match.findOne({ matchId: /^demo(?:-|$)/, status: 'live' })
    .sort({ updatedAt: -1 })
  if (activeDemo) {
    await ensureCurrentInnings(activeDemo)
    return activeDemo
  }

  const teamA = process.env.DEMO_TEAM_A?.trim() || 'India'
  const teamB = process.env.DEMO_TEAM_B?.trim() || 'Australia'
  const match = await Match.findOneAndUpdate(
    { matchId: 'demo' },
    {
      $setOnInsert: {
        matchId: 'demo',
        title: `${teamA} vs ${teamB} - Demo Match`,
        teamA,
        teamB,
        venue: process.env.DEMO_VENUE?.trim() || 'Krikbuzz Demo Ground',
        status: 'live',
        currentInnings: 1,
        currentOver: 0,
        currentBall: 0,
        totalRuns: 0,
        totalWickets: 0,
        totalOvers: readOversLimit(),
        battingTeam: teamA,
        bowlingTeam: teamB,
        tossWinner: teamA,
        tossDecision: 'bat',
        legalBalls: 0,
        overs: '0.0',
        runRate: 0,
        extras: 0,
        lastBallSeq: 0,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )

  await ensureCurrentInnings(match)
  return match
}

export const ADDITIONAL_LIVE_MATCHES = Object.freeze([
  Object.freeze({
    matchId: 'india-england-live',
    title: 'India vs England',
    teamA: 'India',
    teamB: 'England',
    venue: 'Wankhede Stadium',
  }),
  Object.freeze({
    matchId: 'australia-south-africa-live',
    title: 'Australia vs South Africa',
    teamA: 'Australia',
    teamB: 'South Africa',
    venue: 'Melbourne Cricket Ground',
  }),
  Object.freeze({
    matchId: 'new-zealand-pakistan-live',
    title: 'New Zealand vs Pakistan',
    teamA: 'New Zealand',
    teamB: 'Pakistan',
    venue: 'Eden Park',
  }),
])

export async function initializeAdditionalMatches() {
  const matches = []
  for (const fixture of ADDITIONAL_LIVE_MATCHES) {
    const match = await Match.findOneAndUpdate(
      { matchId: fixture.matchId },
      {
        $setOnInsert: {
          ...fixture,
          status: 'live',
          currentInnings: 1,
          currentOver: 0,
          currentBall: 0,
          totalRuns: 0,
          totalWickets: 0,
          totalOvers: readOversLimit(),
          battingTeam: fixture.teamA,
          bowlingTeam: fixture.teamB,
          tossWinner: fixture.teamA,
          tossDecision: 'bat',
          legalBalls: 0,
          overs: '0.0',
          runRate: 0,
          extras: 0,
          lastBallSeq: 0,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    )
    await ensureCurrentInnings(match)
    matches.push(match)
  }
  return matches
}

export async function createDemoCycle(sourceMatch) {
  const activeDemo = await Match.findOne({ matchId: /^demo(?:-|$)/, status: 'live' })
    .sort({ updatedAt: -1 })
  if (activeDemo) {
    await ensureCurrentInnings(activeDemo)
    return activeDemo
  }

  const match = await Match.create({
    matchId: `demo-${randomUUID()}`,
    title: sourceMatch.title,
    teamA: sourceMatch.teamA,
    teamB: sourceMatch.teamB,
    venue: sourceMatch.venue,
    status: 'live',
    currentInnings: 1,
    currentOver: 0,
    currentBall: 0,
    totalRuns: 0,
    totalWickets: 0,
    totalOvers: sourceMatch.totalOvers,
    battingTeam: sourceMatch.teamA,
    bowlingTeam: sourceMatch.teamB,
    tossWinner: sourceMatch.teamA,
    tossDecision: 'bat',
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: 0,
    lastBallSeq: 0,
  })
  await ensureCurrentInnings(match)
  return match
}

export async function ensureCurrentInnings(match) {
  const existing = await Innings.findOne({
    matchId: match.matchId,
    inningsNumber: match.currentInnings,
  })
  if (existing) return existing

  let targetRuns = 0
  if (match.currentInnings === 2) {
    const firstInnings = await Innings.findOne({ matchId: match.matchId, inningsNumber: 1 })
    if (!firstInnings) throw new Error(`First innings missing for match ${match.matchId}`)
    targetRuns = firstInnings.totalRuns + 1
  }

  return Innings.findOneAndUpdate(
    { matchId: match.matchId, inningsNumber: match.currentInnings },
    { $setOnInsert: initialInnings(match, match.currentInnings, match.lastBallSeq, targetRuns) },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )
}

export async function listMatches() {
  return Match.find().sort({ updatedAt: -1 }).lean()
}

export async function findMatch(matchId) {
  return Match.findOne({ matchId }).lean()
}

export async function ensureMatchInnings(match) {
  return ensureCurrentInnings(match)
}

export { readOversLimit }
