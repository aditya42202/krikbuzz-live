import mongoose from 'mongoose'
import ChatMessage from '../models/ChatMessage.js'
import ChatRateLimit from '../models/ChatRateLimit.js'
import Match from '../models/Match.js'
import User from '../models/User.js'
import { moderateMessage } from './moderationService.js'

const RATE_WINDOW_MS = 10_000
const RATE_LIMIT = 5

export function validateChatText(text) {
  if (typeof text !== 'string' || !text.trim()) return 'Message cannot be empty'
  if (text.trim().length > 500) return 'Message cannot exceed 500 characters'
  return null
}

export async function consumeRateLimit(userId, now = new Date(), rateLimitModel = ChatRateLimit) {
  const cutoff = new Date(now.getTime() - RATE_WINDOW_MS)
  const pipeline = [
    {
      $set: {
        timestamps: {
          $filter: {
            input: { $ifNull: ['$timestamps', []] },
            as: 'timestamp',
            cond: { $gt: ['$$timestamp', cutoff] },
          },
        },
      },
    },
    {
      $set: {
        accepted: { $lt: [{ $size: '$timestamps' }, RATE_LIMIT] },
        timestamps: {
          $cond: [
            { $lt: [{ $size: '$timestamps' }, RATE_LIMIT] },
            { $concatArrays: ['$timestamps', [now]] },
            '$timestamps',
          ],
        },
      },
    },
  ]
  let result
  try {
    result = await rateLimitModel.findOneAndUpdate(
      { userId },
      pipeline,
      { upsert: true, updatePipeline: true, returnDocument: 'after' },
    )
  } catch (error) {
    if (error.code !== 11000) throw error
    result = await rateLimitModel.findOneAndUpdate(
      { userId },
      pipeline,
      { updatePipeline: true, returnDocument: 'after' },
    )
  }
  if (!result) throw new Error('Unable to reserve the chat rate-limit slot')
  return result.accepted
}

function publicMessage(message, user) {
  return {
    id: message._id.toString(),
    userId: user._id.toString(),
    name: user.name,
    text: message.text,
    createdAt: message.createdAt,
  }
}

export async function createChatMessage({
  userId,
  matchId,
  text,
  moderate = moderateMessage,
  publish,
  now,
  models = { Match, ChatMessage, User },
  checkRateLimit = consumeRateLimit,
}) {
  const validationMessage = validateChatText(text)
  if (validationMessage) return { status: 400, message: validationMessage }
  const match = await models.Match.exists({ matchId })
  if (!match) return { status: 404, message: 'Match not found' }

  if (!await checkRateLimit(userId, now || new Date())) {
    return { status: 429, message: 'You can send at most 5 messages every 10 seconds' }
  }
  const moderation = await moderate(text.trim())
  if (!moderation.approved) return { status: 422, message: 'Message was rejected by chat moderation' }

  const [message, user] = await Promise.all([
    models.ChatMessage.create({ userId, matchId, text: text.trim(), moderationStatus: 'approved' }),
    models.User.findById(userId).select('name').lean(),
  ])
  if (!user) throw new Error('Authenticated chat user no longer exists')
  const data = publicMessage(message, user)
  await publish?.({ type: 'chat', matchId, message: data })
  return { status: 201, message: data }
}

export async function listChatMessages({ matchId, limit, before }) {
  if (!(await Match.exists({ matchId }))) return null
  if (before && !mongoose.isValidObjectId(before)) {
    return { status: 400, message: 'before must be a valid message cursor' }
  }
  const filter = { matchId, moderationStatus: 'approved' }
  if (before) {
    const cursor = await ChatMessage.findOne({
      _id: new mongoose.Types.ObjectId(before),
      matchId,
    }).select('_id createdAt').lean()
    if (!cursor) return { status: 400, message: 'before does not identify a message in this match' }
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ]
  }
  const rows = await ChatMessage.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate({ path: 'userId', select: 'name' })
    .lean()
  const hasMore = rows.length > limit
  const messages = rows.slice(0, limit).reverse().map(row => ({
    id: row._id.toString(),
    userId: row.userId._id.toString(),
    name: row.userId.name,
    text: row.text,
    createdAt: row.createdAt,
  }))
  return {
    messages,
    nextCursor: hasMore ? rows[limit - 1]._id.toString() : null,
  }
}
