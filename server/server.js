import 'dotenv/config'
import http from 'node:http'
import mongoose from 'mongoose'
import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { loadOutcomeWeights } from './utils/ballGenerator.js'
import Ball from './models/Ball.js'
import Innings from './models/Innings.js'
import Match from './models/Match.js'
import User from './models/User.js'
import Prediction from './models/Prediction.js'
import ChatMessage from './models/ChatMessage.js'
import ChatRateLimit from './models/ChatRateLimit.js'
import AiUsage from './models/AiUsage.js'
import AiRateLimit from './models/AiRateLimit.js'
import { initializeAdditionalMatches, initializeDemoMatch } from './services/matchService.js'
import { provisionConfiguredAdmin, validateAdminConfiguration } from './services/adminProvisioning.js'
import { configuredInterval, setBallBroadcastHandler, startSimulator, stopAllSimulators, stopSimulator } from './services/ballSimulator.js'
import { readOversLimit } from './services/matchService.js'
import { scoreCompletedOver } from './services/predictionService.js'
import { generateBallCommentary, generateInningsSummary } from './services/aiMatchService.js'
import { dailyLimit } from './services/geminiService.js'
import { attachWebSocketServer, closeWebSocketServer, publishMatchEvent } from './websocket/websocketServer.js'

const port = Number(process.env.PORT || 5000)
const app = createApp()
const server = http.createServer(app)
let webSocketServer
let aiRetryTimer
let shuttingDown = false
let shutdownPromise

function validateEnvironment() {
  if (!process.env.JWT_SECRET?.trim()) throw new Error('JWT_SECRET is required')
  if (!process.env.MONGODB_URI?.trim()) throw new Error('MONGODB_URI is required')
  if (process.env.NODE_ENV === 'production' && !process.env.CLIENT_URL?.trim()) {
    throw new Error('CLIENT_URL is required in production')
  }
  if (!process.env.GEMINI_API_KEY?.trim() && !process.env.CHAT_MODERATION_API_KEY?.trim()) {
    console.warn('No Gemini API key is configured; chat moderation and Gemini features will be unavailable.')
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535')
  }
  configuredInterval()
  dailyLimit()
  if ((process.env.AI_PROVIDER || 'gemini').trim().toLowerCase() !== 'gemini') {
    throw new Error('AI_PROVIDER must be gemini')
  }
  loadOutcomeWeights()
  readOversLimit()
  validateAdminConfiguration(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .map(origin => {
      try { return new URL(origin).origin } catch { return origin }
    })
    .filter(Boolean)
  if (!allowedOrigins.length || allowedOrigins.some(origin => {
    try {
      return new URL(origin).origin !== origin
    } catch {
      return true
    }
  })) {
    throw new Error('CLIENT_URL must contain one or more valid origins')
  }
  if (Boolean(process.env.ADMIN_EMAIL) !== Boolean(process.env.ADMIN_PASSWORD)) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured together')
  }
}

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

async function connectWithRetry() {
  while (!shuttingDown) {
    try {
      await connectDatabase(process.env.MONGODB_URI)
      return
    } catch {
      console.error('MongoDB is unavailable; retrying startup in 5 seconds.')
      await delay(5000)
    }
  }
  throw new Error('Startup interrupted by shutdown')
}

async function listen() {
  await new Promise((resolve, reject) => {
    const onError = error => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port)
  })
}

async function startServer() {
  validateEnvironment()
  await connectWithRetry()
  if (shuttingDown) return

  await Promise.all([User.init(), Match.init(), Innings.init(), Ball.init()])
  await Promise.all([
    Prediction.init(), ChatMessage.init(), ChatRateLimit.init(), AiUsage.init(), AiRateLimit.init(),
  ])
  await provisionConfiguredAdmin(User, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  webSocketServer = attachWebSocketServer(server)
  const announcedOvers = new Set()
  setBallBroadcastHandler(async ball => {
    webSocketServer.publishPersistedBall(ball)
    void generateBallCommentary(ball, { publish: publishMatchEvent }).catch(error => {
      console.error(`AI commentary failed for match ${ball.matchId} ball ${ball.seq} (${error.name || 'Error'}, status=${error.status || 500}): ${error.message || 'Unknown failure'}`)
    })
    const overKey = `${ball.matchId}:${ball.innings}:${ball.overNumber}`
    if (!announcedOvers.has(overKey)) {
      announcedOvers.add(overKey)
      publishMatchEvent({
        type: 'prediction_locked',
        matchId: ball.matchId,
        innings: ball.innings,
        over: ball.overNumber,
      })
    }
    const innings = await Innings.findOne({
      matchId: ball.matchId,
      inningsNumber: ball.innings,
    }).lean()
    if (innings?.status === 'completed') {
      void generateInningsSummary(ball.matchId, ball.innings, { publish: publishMatchEvent }).catch(error => {
        console.error(`AI innings summary failed for match ${ball.matchId} innings ${ball.innings} (${error.name || 'Error'}).`)
      })
    }
    if (innings && (innings.legalBalls >= (ball.overNumber + 1) * 6 || innings.status === 'completed')) {
      await scoreCompletedOver({
        matchId: ball.matchId,
        innings: ball.innings,
        over: ball.overNumber,
        publish: publishMatchEvent,
      })
    }
  })
  aiRetryTimer = setInterval(() => {
    if (shuttingDown) return
    void Ball.find({
      aiCommentaryStatus: { $in: ['failed', 'unavailable'] },
    }).sort({ updatedAt: -1 }).limit(12).lean().then(balls => {
      for (const ball of balls) {
        void generateBallCommentary(ball, { publish: publishMatchEvent }).catch(error => {
          console.error(`AI commentary retry failed for match ${ball.matchId} ball ${ball.seq} (${error.status || 500}).`)
        })
      }
    }).catch(error => {
      console.error(`Could not find AI commentary to retry: ${error.message || 'Unknown failure'}`)
    })
  }, 60_000)
  aiRetryTimer.unref?.()
  const demoMatch = await initializeDemoMatch()
  const additionalMatches = await initializeAdditionalMatches()
  if (demoMatch.status === 'live') startSimulator(demoMatch.matchId)
  for (const match of additionalMatches) {
    if (match.status === 'live') startSimulator(match.matchId)
  }

  await listen()
  console.log(`Krikbuzz Live API listening on port ${port}`)
  if (demoMatch.status === 'live') console.log('Demo match simulator is running.')
  if (additionalMatches.some(match => match.status === 'live')) {
    console.log(`Started ${additionalMatches.filter(match => match.status === 'live').length} additional live match simulators.`)
  }
}

async function shutdown(signal) {
  if (shutdownPromise) return shutdownPromise
  shuttingDown = true
  shutdownPromise = (async () => {
    console.log(`Received ${signal}; shutting down.`)
    if (aiRetryTimer) clearInterval(aiRetryTimer)
    stopAllSimulators()
    if (webSocketServer) await closeWebSocketServer(webSocketServer, server)
    if (server.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
    await mongoose.disconnect()
  })()
  return shutdownPromise
}

process.once('SIGINT', () => { void shutdown('SIGINT') })
process.once('SIGTERM', () => { void shutdown('SIGTERM') })

startServer().catch(async error => {
  const missingConfiguration = ['JWT_SECRET', 'MONGODB_URI']
    .filter(name => !process.env[name]?.trim())
  if (missingConfiguration.length) {
    console.error(`Startup failed: set ${missingConfiguration.join(' and ')} in server/.env.`)
  } else {
    const detail = error.code === 'ADMIN_BOOTSTRAP_MISMATCH'
      ? error.message
      : error.message || error.name || 'Unknown startup error'
    console.error(`Startup failed: ${detail}`)
  }
  stopAllSimulators()
  if (webSocketServer) await closeWebSocketServer(webSocketServer, server)
  if (server.listening) await new Promise(resolve => server.close(resolve))
  await mongoose.disconnect()
  process.exitCode = 1
})
