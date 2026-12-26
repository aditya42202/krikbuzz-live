import Ball from '../models/Ball.js'
import Innings from '../models/Innings.js'
import Match from '../models/Match.js'
import Prediction from '../models/Prediction.js'
import User from '../models/User.js'

export const PREDICTION_BUCKETS = Object.freeze(['0-5', '6-10', '11+'])

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5'
  if (runs <= 10) return '6-10'
  return '11+'
}

export function pointsForPrediction(predictedBucket, actualRuns) {
  const buckets = PREDICTION_BUCKETS
  const predictedIndex = buckets.indexOf(predictedBucket)
  const actualIndex = buckets.indexOf(bucketForRuns(actualRuns))
  if (predictedIndex < 0) throw new TypeError('Invalid prediction bucket')
  if (predictedIndex === actualIndex) return 10
  return Math.abs(predictedIndex - actualIndex) === 1 ? 3 : 0
}

export async function createPrediction({
  userId,
  matchId,
  innings,
  over,
  bucket,
  models = { Match, Innings, Ball, Prediction },
}) {
  if (!Number.isInteger(innings) || innings < 1 || innings > 2
    || !Number.isInteger(over) || over < 0
    || !PREDICTION_BUCKETS.includes(bucket)) {
    return { status: 400, message: 'A valid innings, over, and prediction bucket are required' }
  }
  const match = await models.Match.findOne({ matchId }).lean()
  if (!match) return { status: 404, message: 'Match not found' }
  if (match.status !== 'live' || match.currentInnings !== innings) {
    return { status: 409, message: 'Predictions are not open for this innings' }
  }
  const currentInnings = await models.Innings.findOne({ matchId, inningsNumber: innings }).lean()
  if (!currentInnings || currentInnings.status !== 'in_progress'
    || Math.floor(currentInnings.legalBalls / 6) !== over) {
    return { status: 409, message: 'Predictions are locked or this is not the upcoming over' }
  }
  const started = await models.Ball.exists({ matchId, innings, overNumber: over })
  if (started) return { status: 409, message: 'Predictions are locked because the over has started' }
  try {
    const prediction = await models.Prediction.create({ userId, matchId, innings, over, bucket })
    return { status: 201, prediction }
  } catch (error) {
    if (error.code === 11000) return { status: 409, message: 'You already predicted this over' }
    throw error
  }
}

export async function getPredictions({ userId, matchId }) {
  const match = await Match.findOne({ matchId }).select('status currentInnings').lean()
  if (!match) return null
  const predictions = await Prediction.find({ userId, matchId })
    .sort({ innings: -1, over: -1 })
    .lean()
  return { predictions }
}

export async function getMyPredictionState({ userId, matchId }) {
  const match = await Match.findOne({ matchId }).select('status currentInnings').lean()
  if (!match) return null
  const innings = match.status === 'live'
    ? await Innings.findOne({ matchId, inningsNumber: match.currentInnings }).lean()
    : null
  const over = innings ? Math.floor(innings.legalBalls / 6) : null
  const isOpen = Boolean(innings?.status === 'in_progress'
    && !(await Ball.exists({ matchId, innings: innings.inningsNumber, overNumber: over })))
  const current = innings?.status === 'in_progress'
    ? await Prediction.findOne({ userId, matchId, innings: innings.inningsNumber, over }).lean()
    : null
  const previous = await Prediction.find({ userId, matchId })
    .sort({ innings: -1, over: -1 })
    .limit(20)
    .lean()
  return {
    current: current || null,
    currentInnings: innings?.inningsNumber ?? match.currentInnings,
    upcomingOver: over,
    isOpen,
    predictions: previous,
  }
}

export async function getLeaderboard({
  matchId,
  limit,
  offset,
  userId,
  models = { Match, Prediction, User },
}) {
  if (!(await models.Match.exists({ matchId }))) return null
  const aggregated = await models.Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        scoredPredictions: { $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] } },
        exactPredictions: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'scored'] }, { $eq: ['$points', 10] }] },
              1,
              0,
            ],
          },
        },
        correctPredictions: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'scored'] }, { $gt: ['$points', 0] }] },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: models.User.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [{ $project: { _id: 1, name: 1 } }],
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $set: {
        rankSortKey: {
          points: { $multiply: ['$points', -1] },
          exactPredictions: { $multiply: ['$exactPredictions', -1] },
          correctPredictions: { $multiply: ['$correctPredictions', -1] },
          userId: '$_id',
        },
      },
    },
    {
      $setWindowFields: {
        sortBy: { rankSortKey: 1 },
        output: { rank: { $documentNumber: {} } },
      },
    },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: '$user.name',
        points: 1,
        rank: 1,
        exactPredictions: 1,
        correctPredictions: 1,
        totalPredictions: 1,
        accuracy: {
          $cond: [
            { $gt: ['$scoredPredictions', 0] },
            { $round: [{ $multiply: [{ $divide: ['$correctPredictions', '$scoredPredictions'] }, 100] }, 2] },
            0,
          ],
        },
      },
    },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        rows: [{ $skip: offset }, { $limit: limit }],
        ...(userId
          ? { currentUser: [{ $match: { userId: userId.toString() } }, { $project: { _id: 0, rank: 1 } }] }
          : {}),
      },
    },
  ])
  const result = aggregated[0] || { metadata: [], rows: [] }
  return {
    total: result.metadata[0]?.total || 0,
    currentUserRank: result.currentUser?.[0]?.rank ?? null,
    leaderboard: result.rows.map((row, index) => ({ ...row, rank: row.rank ?? offset + index + 1 })),
  }
}

export async function scoreCompletedOver({
  matchId,
  innings,
  over,
  publish,
  models = { Ball, Prediction },
  loadLeaderboard = getLeaderboard,
}) {
  const [runs, predictions] = await Promise.all([
    models.Ball.aggregate([
      { $match: { matchId, innings, overNumber: over } },
      { $group: { _id: null, runs: { $sum: '$totalRuns' } } },
    ]),
    models.Prediction.find({ matchId, innings, over, status: 'locked' }).lean(),
  ])
  const actualRuns = runs[0]?.runs ?? 0
  let scored = false
  for (const prediction of predictions) {
    const points = pointsForPrediction(prediction.bucket, actualRuns)
    const updated = await models.Prediction.findOneAndUpdate(
      { _id: prediction._id, status: 'locked' },
      { $set: { status: 'scored', actualRuns, points, scoredAt: new Date() } },
      { returnDocument: 'after', runValidators: true },
    ).lean()
    if (updated) scored = true
  }
  if (scored) {
    await publish?.({
      type: 'prediction_result',
      matchId,
      innings,
      over,
      actualRuns,
    })
    await publish?.({
      type: 'leaderboard_update',
      matchId,
      ...(await loadLeaderboard({ matchId, limit: 100, offset: 0 })),
    })
  }
  return { actualRuns, scored }
}
