import { createDemoCycle, findMatch, listMatches } from '../services/matchService.js'
import { startSimulator, stopSimulator, ballSimulator } from '../services/ballSimulator.js'
import {
  buildAdvancedAnalytics,
  buildMatchTimeline,
  buildPlayerStatistics,
  buildScorecard,
} from '../services/matchAnalytics.js'
import Ball from '../models/Ball.js'
import Innings from '../models/Innings.js'
import Match from '../models/Match.js'

async function loadAnalytics(matchId) {
  const match = await findMatch(matchId)
  if (!match) return null
  const [innings, balls] = await Promise.all([
    Innings.find({ matchId }).sort({ inningsNumber: 1 }).lean(),
    Ball.find({ matchId }).sort({ seq: 1 }).lean(),
  ])
  return { match, innings, balls }
}

export async function getMatches(req, res, next) {
  try {
    res.json({ matches: await listMatches() })
  } catch (error) { next(error) }
}

export async function getMatchBalls(req, res, next) {
  try {
    const rawSince = req.query.since ?? '0'
    const since = Number(rawSince)
    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({ message: 'since must be a non-negative integer' })
    }
    const rawLimit = req.query.limit ?? '100'
    const limit = Number(rawLimit)
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      return res.status(400).json({ message: 'limit must be an integer between 1 and 500' })
    }
    const match = await findMatch(req.params.id)
    if (!match) return res.status(404).json({ message: 'Match not found' })

    const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: since } })
      .sort({ seq: 1 })
      .limit(limit)
      .lean()
    res.json({
      balls: balls.map(({ _id, __v, createdAt, updatedAt, ...ball }) => ball),
    })
  } catch (error) { next(error) }
}

export async function getMatchScorecard(req, res, next) {
  try {
    const data = await loadAnalytics(req.params.id)
    if (!data) return res.status(404).json({ message: 'Match not found' })
    res.json({ scorecard: buildScorecard(data.match, data.innings, data.balls) })
  } catch (error) { next(error) }
}

export async function getMatchPlayerStatistics(req, res, next) {
  try {
    const data = await loadAnalytics(req.params.id)
    if (!data) return res.status(404).json({ message: 'Match not found' })
    res.json({ statistics: buildPlayerStatistics(data.match, data.innings, data.balls) })
  } catch (error) { next(error) }
}

export async function getMatchAnalytics(req, res, next) {
  try {
    const data = await loadAnalytics(req.params.id)
    if (!data) return res.status(404).json({ message: 'Match not found' })
    res.json({ analytics: buildAdvancedAnalytics(data.match, data.innings, data.balls) })
  } catch (error) { next(error) }
}

export async function getMatchOverSummaries(req, res, next) {
  try {
    const data = await loadAnalytics(req.params.id)
    if (!data) return res.status(404).json({ message: 'Match not found' })
    const scorecard = buildScorecard(data.match, data.innings, data.balls)
    res.json({ overs: scorecard.innings.flatMap(innings => innings.overs) })
  } catch (error) { next(error) }
}

export async function getMatchTimeline(req, res, next) {
  try {
    const data = await loadAnalytics(req.params.id)
    if (!data) return res.status(404).json({ message: 'Match not found' })
    res.json({ events: buildMatchTimeline(data.match, data.innings, data.balls) })
  } catch (error) { next(error) }
}

export async function getMatchHistory(req, res, next) {
  try {
    const matches = await Match.find({ status: 'completed' })
      .sort({ updatedAt: -1 })
      .lean()
    const matchIds = matches.map(match => match.matchId)
    const [innings, balls] = await Promise.all([
      Innings.find({ matchId: { $in: matchIds } }).sort({ inningsNumber: 1 }).lean(),
      Ball.find({ matchId: { $in: matchIds } }).sort({ seq: 1 }).lean(),
    ])
    const history = matches.map(match => {
      const matchInnings = innings.filter(item => item.matchId === match.matchId)
      const scorecard = buildScorecard(
        match,
        matchInnings,
        balls.filter(ball => ball.matchId === match.matchId),
      )
      const [first, second] = scorecard.innings
      const result = !first || !second
        ? 'Result unavailable'
        : first.totals.runs === second.totals.runs
          ? 'Match tied'
          : second.totals.runs > first.totals.runs
            ? `${second.battingTeam} won`
            : `${first.battingTeam} won`
      return {
        match,
        result,
        innings: scorecard.innings.map(item => ({
          inningsNumber: item.inningsNumber,
          battingTeam: item.battingTeam,
          bowlingTeam: item.bowlingTeam,
          status: item.status,
          targetRuns: item.targetRuns,
          totals: item.totals,
        })),
      }
    })
    res.json({ matches: history })
  } catch (error) { next(error) }
}

export async function controlSimulator(req, res, next) {
  try {
    const { action } = req.body || {}
    if (!['start', 'pause', 'stop'].includes(action)) {
      return res.status(400).json({ message: 'action must be start, pause or stop' })
    }
    const match = await findMatch(req.params.id)
    if (!match) return res.status(404).json({ message: 'Match not found' })
    if (match.status === 'completed' && action === 'start') {
      if (!match.matchId.startsWith('demo')) {
        return res.status(409).json({ message: 'Only completed demo matches can start a new demo cycle' })
      }
      const nextMatch = await createDemoCycle(match)
      const result = startSimulator(nextMatch.matchId)
      return res.json({
        matchId: nextMatch.matchId,
        previousMatchId: match.matchId,
        action,
        simulator: result.status,
        running: ballSimulator.isRunning(nextMatch.matchId),
      })
    }
    if (match.status !== 'live') {
      return res.status(409).json({ message: `Cannot control a ${match.status} match` })
    }

    const result = action === 'start'
      ? startSimulator(match.matchId)
      : stopSimulator(match.matchId)
    res.json({ matchId: match.matchId, action, simulator: result.status, running: ballSimulator.isRunning(match.matchId) })
  } catch (error) { next(error) }
}
