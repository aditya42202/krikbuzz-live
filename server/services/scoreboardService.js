import Match from '../models/Match.js'
import Innings from '../models/Innings.js'
import { applyDelivery } from '../utils/cricketRules.js'

function valuesForInnings(innings, delivery) {
  return {
    totalRuns: delivery.totalRuns,
    wickets: delivery.wickets,
    legalBalls: delivery.legalBalls,
    overs: delivery.overs,
    runRate: delivery.runRate,
    extras: delivery.extras,
    currentStriker: delivery.currentStriker,
    currentNonStriker: delivery.currentNonStriker,
    status: delivery.status,
    lastProcessedSeq: innings.lastProcessedSeq + 1,
  }
}

export async function applyBall(match, ball) {
  let innings = await Innings.findOne({
    matchId: match.matchId,
    inningsNumber: ball.innings,
  })
  if (!innings) throw new Error(`Innings ${ball.innings} is missing for match ${match.matchId}`)

  if (innings.lastProcessedSeq < ball.seq) {
    if (innings.lastProcessedSeq + 1 !== ball.seq) {
      throw new Error(`Out-of-order ball ${ball.seq} for match ${match.matchId}`)
    }
    const delivery = applyDelivery(innings.toObject(), ball)
    innings = await Innings.findOneAndUpdate(
      { _id: innings._id, lastProcessedSeq: { $lt: ball.seq } },
      { $set: valuesForInnings(innings, delivery) },
      { returnDocument: 'after', runValidators: true },
    ) || await Innings.findById(innings._id)
  }

  if (match.lastBallSeq >= ball.seq) return match

  let matchValues = {
    currentInnings: innings.inningsNumber,
    currentOver: Math.floor(innings.legalBalls / 6),
    currentBall: innings.legalBalls % 6,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    totalRuns: innings.totalRuns,
    totalWickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: innings.overs,
    runRate: innings.runRate,
    extras: innings.extras,
    status: innings.status === 'completed' ? 'completed' : 'live',
    lastBallSeq: ball.seq,
  }

  if (innings.inningsNumber === 1 && innings.status === 'completed') {
    await Innings.findOneAndUpdate(
      { matchId: match.matchId, inningsNumber: 2 },
      {
        $setOnInsert: {
          matchId: match.matchId,
          inningsNumber: 2,
          battingTeam: match.bowlingTeam,
          bowlingTeam: match.battingTeam,
          totalRuns: 0,
          wickets: 0,
          legalBalls: 0,
          overs: '0.0',
          runRate: 0,
          extras: 0,
          status: 'in_progress',
          oversLimit: match.totalOvers,
          targetRuns: innings.totalRuns + 1,
          currentStriker: 'Batter 1',
          currentNonStriker: 'Batter 2',
          lastProcessedSeq: ball.seq,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    )
    matchValues = {
      ...matchValues,
      currentInnings: 2,
      currentOver: 0,
      currentBall: 0,
      battingTeam: match.bowlingTeam,
      bowlingTeam: match.battingTeam,
      totalRuns: 0,
      totalWickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: 0,
      extras: 0,
      status: 'live',
    }
  }

  await Match.findOneAndUpdate(
    { matchId: match.matchId, lastBallSeq: { $lt: ball.seq } },
    { $set: matchValues },
    { returnDocument: 'after', runValidators: true },
  )
  return matchValues
}
