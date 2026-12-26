import Ball from '../models/Ball.js'
import Innings from '../models/Innings.js'
import Match from '../models/Match.js'
import { generateBall } from '../utils/ballGenerator.js'
import { ensureMatchInnings } from './matchService.js'
import { applyBall } from './scoreboardService.js'

let broadcastBall = () => {}

function configuredInterval() {
  const requested = Number(process.env.SIMULATOR_INTERVAL_MS || 2500)
  if (!Number.isFinite(requested) || requested < 100) {
    throw new Error('SIMULATOR_INTERVAL_MS must be at least 100 milliseconds')
  }
  return Math.min(requested, 3000)
}

export class BallSimulator {
  constructor({
    loadMatch,
    loadInnings,
    findBall,
    saveBall,
    applyPersistedBall,
    onPersistedBall = () => {},
    makeBall = generateBall,
    intervalMs = configuredInterval(),
    logger = console,
  }) {
    this.loadMatch = loadMatch
    this.loadInnings = loadInnings
    this.findBall = findBall
    this.saveBall = saveBall
    this.applyPersistedBall = applyPersistedBall
    this.onPersistedBall = onPersistedBall
    this.makeBall = makeBall
    this.intervalMs = Math.min(intervalMs, 3000)
    this.logger = logger
    this.timers = new Map()
    this.busyMatches = new Set()
    this.failedMatches = new Set()
  }

  start(matchId) {
    if (this.timers.has(matchId)) return { status: 'already_running' }
    const timer = setInterval(() => {
      this.tick(matchId).catch(error => this.reportFailure(matchId, error))
    }, this.intervalMs)
    timer.unref?.()
    this.timers.set(matchId, timer)
    this.tick(matchId).catch(error => this.reportFailure(matchId, error))
    return { status: 'started' }
  }

  stop(matchId) {
    const timer = this.timers.get(matchId)
    if (!timer) return { status: 'not_running' }
    clearInterval(timer)
    this.timers.delete(matchId)
    return { status: 'stopped' }
  }

  stopAll() {
    for (const matchId of this.timers.keys()) this.stop(matchId)
  }

  isRunning(matchId) {
    return this.timers.has(matchId)
  }

  async tick(matchId) {
    if (this.busyMatches.has(matchId)) return { status: 'in_progress' }
    this.busyMatches.add(matchId)
    try {
      const match = await this.loadMatch(matchId)
      if (!match) throw new Error(`Match ${matchId} was not found`)
      if (match.status !== 'live') {
        this.stop(matchId)
        return { status: match.status }
      }

      const seq = match.lastBallSeq + 1
      let ball = await this.findBall(matchId, seq)
      if (!ball) {
        const innings = await this.loadInnings(matchId, match.currentInnings)
        if (!innings) throw new Error(`Innings ${match.currentInnings} is missing for match ${matchId}`)
        const delivery = this.makeBall(innings)
        const pending = {
          matchId,
          innings: match.currentInnings,
          seq,
          ...delivery,
        }
        try {
          ball = await this.saveBall(pending)
        } catch (error) {
          if (error.code !== 11000) throw error
          ball = await this.findBall(matchId, seq)
          if (!ball) throw error
        }
      }

      await this.applyPersistedBall(match, ball)
      await this.onPersistedBall(ball)
      this.failedMatches.delete(matchId)
      return { status: 'ball_processed', seq: ball.seq }
    } finally {
      this.busyMatches.delete(matchId)
    }
  }

  reportFailure(matchId, error) {
    if (this.failedMatches.has(matchId)) return
    this.failedMatches.add(matchId)
    this.logger.error(`Simulator could not process match ${matchId} (${error?.name || 'Error'}); it will retry.`)
  }
}

export const ballSimulator = new BallSimulator({
  loadMatch: matchId => Match.findOne({ matchId }).lean(),
  loadInnings: async (matchId, inningsNumber) => {
    const match = await Match.findOne({ matchId }).lean()
    if (!match) return null
    await ensureMatchInnings(match)
    return Innings.findOne({ matchId, inningsNumber }).lean()
  },
  findBall: (matchId, seq) => Ball.findOne({ matchId, seq }).lean(),
  saveBall: async ball => (await Ball.create(ball)).toObject(),
  applyPersistedBall: applyBall,
  onPersistedBall: ball => broadcastBall(ball),
})

export function setBallBroadcastHandler(handler) {
  if (typeof handler !== 'function') throw new TypeError('Ball broadcast handler must be a function')
  broadcastBall = handler
}

export function startSimulator(matchId) {
  return ballSimulator.start(matchId)
}

export function stopSimulator(matchId) {
  return ballSimulator.stop(matchId)
}

export function stopAllSimulators() {
  ballSimulator.stopAll()
}

export { configuredInterval }
