import {
  createPrediction,
  getLeaderboard,
  getMyPredictionState,
  getPredictions,
} from '../services/predictionService.js'
import { createChatMessage, listChatMessages } from '../services/chatService.js'
import { publishMatchEvent } from '../websocket/websocketServer.js'

export async function postPrediction(req, res, next) {
  try {
    const result = await createPrediction({
      userId: req.userId,
      matchId: req.params.id,
      innings: req.body?.innings,
      over: req.body?.over,
      bucket: req.body?.bucket,
    })
    if (result.message) return res.status(result.status).json({ message: result.message })
    res.status(result.status).json({ prediction: result.prediction })
  } catch (error) { next(error) }
}

export async function listPredictions(req, res, next) {
  try {
    const result = await getPredictions({ userId: req.userId, matchId: req.params.id })
    if (!result) return res.status(404).json({ message: 'Match not found' })
    res.json(result)
  } catch (error) { next(error) }
}

export async function getMyPredictions(req, res, next) {
  try {
    const result = await getMyPredictionState({ userId: req.userId, matchId: req.params.id })
    if (!result) return res.status(404).json({ message: 'Match not found' })
    res.json(result)
  } catch (error) { next(error) }
}

export async function getMatchLeaderboard(req, res, next) {
  try {
    const rawLimit = req.query.limit ?? '50'
    const rawOffset = req.query.offset ?? '0'
    const limit = Number(rawLimit)
    const offset = Number(rawOffset)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100
      || !Number.isSafeInteger(offset) || offset < 0) {
      return res.status(400).json({ message: 'limit must be 1–100 and offset must be non-negative' })
    }
    const result = await getLeaderboard({ matchId: req.params.id, limit, offset })
    if (!result) return res.status(404).json({ message: 'Match not found' })
    res.json(result)
  } catch (error) { next(error) }
}

export async function getMyMatchLeaderboardRank(req, res, next) {
  try {
    const result = await getLeaderboard({
      matchId: req.params.id,
      limit: 1,
      offset: 0,
      userId: req.userId,
    })
    if (!result) return res.status(404).json({ message: 'Match not found' })
    res.json({ rank: result.currentUserRank })
  } catch (error) { next(error) }
}

export async function postChatMessage(req, res, next) {
  try {
    const result = await createChatMessage({
      userId: req.userId,
      matchId: req.params.id,
      text: req.body?.text,
      publish: publishMatchEvent,
    })
    if (result.message?.id) return res.status(result.status).json({ message: result.message })
    res.status(result.status).json({ message: result.message })
  } catch (error) { next(error) }
}

export async function getChatMessages(req, res, next) {
  try {
    const rawLimit = req.query.limit ?? '50'
    const limit = Number(rawLimit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ message: 'limit must be an integer between 1 and 100' })
    }
    const result = await listChatMessages({
      matchId: req.params.id,
      limit,
      before: req.query.before,
    })
    if (!result) return res.status(404).json({ message: 'Match not found' })
    if (result.status) return res.status(result.status).json({ message: result.message })
    res.json(result)
  } catch (error) { next(error) }
}
