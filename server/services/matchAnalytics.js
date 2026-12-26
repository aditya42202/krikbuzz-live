import { calculateRunRate, formatOvers } from '../utils/cricketRules.js'

const NON_BOWLER_WICKETS = new Set(['run out', 'obstructing the field', 'retired out', 'retired hurt', 'hit the ball twice'])

function isBowlerWicket(ball) {
  return ball.wicket && !NON_BOWLER_WICKETS.has((ball.wicketType || '').toLowerCase())
}

function buildInningsScorecard(innings, balls) {
  const batters = new Map()
  const bowlers = new Map()
  const extrasByType = { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0 }
  const overs = new Map()
  const fallOfWickets = []
  let extrasTotal = 0
  let totalRuns = 0
  let wickets = 0
  let legalBalls = 0

  for (const ball of balls) {
    totalRuns += ball.totalRuns
    extrasTotal += ball.extras
    wickets += ball.wicket ? 1 : 0
    legalBalls += ball.isLegalDelivery ? 1 : 0
    if (ball.wicket) {
      fallOfWickets.push({
        wicket: wickets,
        score: totalRuns,
        batter: ball.dismissedBatsman || ball.batsman,
        over: `${ball.overNumber}.${ball.ballNumber}`,
        seq: ball.seq,
      })
    }
    let batter = batters.get(ball.batsman)
    if (!batter) {
      batter = {
        name: ball.batsman,
        dismissal: 'not out',
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
      }
      batters.set(ball.batsman, batter)
    }
    batter.runs += ball.runs
    if (ball.extraType !== 'wide') batter.balls += 1
    if (ball.runs === 4) batter.fours += 1
    if (ball.runs === 6) batter.sixes += 1
    const dismissedBatsman = ball.dismissedBatsman || (ball.wicket ? ball.batsman : '')
    if (ball.wicket && dismissedBatsman) {
      const dismissed = batters.get(dismissedBatsman) || {
        name: dismissedBatsman,
        dismissal: 'not out',
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
      }
      dismissed.dismissal = ball.wicketType || 'out'
      batters.set(dismissedBatsman, dismissed)
    }

    let bowler = bowlers.get(ball.bowler)
    if (!bowler) {
      bowler = { name: ball.bowler, legalBalls: 0, maidens: 0, runs: 0, wickets: 0 }
      bowlers.set(ball.bowler, bowler)
    }
    if (ball.isLegalDelivery) bowler.legalBalls += 1
    const byes = ['bye', 'leg-bye'].includes(ball.extraType) ? ball.extras : 0
    bowler.runs += Math.max(0, ball.totalRuns - byes)
    if (isBowlerWicket(ball)) bowler.wickets += 1

    const extraType = {
      wide: 'wides',
      'no-ball': 'noBalls',
      bye: 'byes',
      'leg-bye': 'legByes',
    }[ball.extraType]
    if (extraType) extrasByType[extraType] += ball.extras
    let over = overs.get(ball.overNumber)
    if (!over) {
      over = { innings: innings.inningsNumber, overNumber: ball.overNumber, runs: 0, wickets: 0, extras: 0, deliveries: [] }
      overs.set(ball.overNumber, over)
    }
    over.runs += ball.totalRuns
    over.extras += ball.extras
    if (ball.wicket) over.wickets += 1
    over.deliveries.push({
      seq: ball.seq,
      ballNumber: ball.ballNumber,
      outcome: ball.commentary || `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`,
      runs: ball.totalRuns,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
      isLegalDelivery: ball.isLegalDelivery,
    })
  }

  if (innings.status === 'in_progress' && innings.wickets < 10) {
    for (const name of [innings.currentStriker, innings.currentNonStriker]) {
      if (name && !batters.has(name)) {
        batters.set(name, { name, dismissal: 'not out', runs: 0, balls: 0, fours: 0, sixes: 0 })
      }
    }
  }

  for (const over of overs.values()) {
    const legalBalls = over.deliveries.filter(delivery => delivery.isLegalDelivery).length
    const concededRuns = over.deliveries.reduce((sum, delivery) => {
      const isBye = ['bye', 'leg-bye'].includes(delivery.extraType)
      return sum + delivery.runs - (isBye ? delivery.extras : 0)
    }, 0)
    if (legalBalls === 6 && concededRuns === 0) {
      const overBowler = balls.find(ball => ball.overNumber === over.overNumber)?.bowler
      const bowler = bowlers.get(overBowler)
      if (bowler) bowler.maidens += 1
    }
  }

  return {
    inningsNumber: innings.inningsNumber,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    status: innings.status,
    targetRuns: innings.targetRuns,
    totals: {
      runs: totalRuns,
      wickets,
      overs: formatOvers(legalBalls),
      legalBalls,
      runRate: calculateRunRate(totalRuns, legalBalls),
      extras: extrasTotal,
      extrasByType,
    },
    fallOfWickets,
    batting: [...batters.values()].map(player => ({
      ...player,
      strikeRate: player.balls ? Number((player.runs * 100 / player.balls).toFixed(2)) : 0,
    })),
    bowling: [...bowlers.values()].map(player => ({
      name: player.name,
      overs: formatOvers(player.legalBalls),
      legalBalls: player.legalBalls,
      maidens: player.maidens,
      runs: player.runs,
      wickets: player.wickets,
      economy: calculateRunRate(player.runs, player.legalBalls),
    })),
    overs: [...overs.values()].sort((a, b) => a.overNumber - b.overNumber),
  }
}

export function buildScorecard(match, innings, balls) {
  const orderedBalls = [...balls].sort((a, b) => a.seq - b.seq)
  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    innings: [...innings]
      .sort((a, b) => a.inningsNumber - b.inningsNumber)
      .map(item => buildInningsScorecard(
        item,
        orderedBalls.filter(ball => ball.innings === item.inningsNumber),
      )),
  }
}

export function buildPlayerStatistics(match, innings, balls) {
  const card = buildScorecard(match, innings, balls)
  const currentInnings = innings.find(item => item.inningsNumber === match.currentInnings)
  const currentCard = card.innings.find(item => item.inningsNumber === match.currentInnings)
  if (!currentInnings || !currentCard) return { innings: match.currentInnings, batters: [], bowler: null, target: null, requiredRunRate: null, partnershipRuns: 0 }

  const getBatter = name => currentCard.batting.find(player => player.name === name) || {
    name, dismissal: 'not out', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0,
  }
  const inningsBalls = balls.filter(ball => ball.innings === currentInnings.inningsNumber).sort((a, b) => a.seq - b.seq)
  const lastWicketIndex = inningsBalls.reduce((index, ball, currentIndex) => ball.wicket ? currentIndex : index, -1)
  const partnershipRuns = inningsBalls.slice(lastWicketIndex + 1).reduce((sum, ball) => sum + ball.totalRuns, 0)
  const partnershipBalls = inningsBalls.slice(lastWicketIndex + 1)
    .filter(ball => ball.extraType !== 'wide')
    .length
  const latestBall = inningsBalls[inningsBalls.length - 1]
  const currentOver = Math.floor(currentCard.totals.legalBalls / 6)
  const currentOverBalls = inningsBalls.filter(ball => ball.overNumber === currentOver)
  const activeBowlerName = currentOverBalls[currentOverBalls.length - 1]?.bowler
  const bowler = activeBowlerName
    ? currentCard.bowling.find(player => player.name === activeBowlerName) || null
    : null
  const remainingBalls = currentInnings.oversLimit * 6 - currentCard.totals.legalBalls
  const requiredRuns = currentInnings.targetRuns ? currentInnings.targetRuns - currentCard.totals.runs : null

  return {
    innings: currentInnings.inningsNumber,
    batters: [getBatter(currentInnings.currentStriker), getBatter(currentInnings.currentNonStriker)],
    bowler,
    target: currentInnings.targetRuns || null,
    requiredRunRate: requiredRuns === null || remainingBalls <= 0
      ? null
      : Number((Math.max(0, requiredRuns) * 6 / remainingBalls).toFixed(2)),
    partnershipRuns,
    partnershipBalls,
    currentBowler: activeBowlerName || null,
    lastDeliverySeq: latestBall?.seq ?? null,
  }
}

export function buildMatchTimeline(match, innings, balls) {
  const events = []
  const sortedBalls = [...balls].sort((a, b) => a.seq - b.seq)
  let previousInnings = null
  const byOver = new Map()

  for (const ball of sortedBalls) {
    if (previousInnings !== null && ball.innings !== previousInnings) {
      events.push({ seq: ball.seq, order: 0, type: 'innings_transition', innings: ball.innings, description: `Innings ${ball.innings} started` })
    }
    previousInnings = ball.innings

    const eventType = ball.wicket ? 'wicket' : ball.runs === 6 ? 'six' : ball.runs === 4 ? 'four' : null
    if (eventType) {
      events.push({
        seq: ball.seq,
        order: 1,
        type: eventType,
        innings: ball.innings,
        description: ball.commentary || `${eventType === 'wicket' ? 'Wicket' : `${ball.runs} runs`}`,
        timestamp: ball.timestamp,
      })
    }

    const key = `${ball.innings}:${ball.overNumber}`
    const over = byOver.get(key) || { runs: 0, wickets: 0, legalBalls: 0, seq: ball.seq, innings: ball.innings, overNumber: ball.overNumber, timestamp: ball.timestamp }
    over.runs += ball.totalRuns
    over.wickets += ball.wicket ? 1 : 0
    over.legalBalls += ball.isLegalDelivery ? 1 : 0
    over.seq = ball.seq
    over.timestamp = ball.timestamp
    byOver.set(key, over)
    if (ball.isLegalDelivery && ball.ballNumber === 6) {
      events.push({
        seq: ball.seq,
        order: 2,
        type: 'over_complete',
        innings: ball.innings,
        description: `Over ${ball.overNumber + 1}: ${over.runs} runs${over.wickets ? `, ${over.wickets} wicket${over.wickets === 1 ? '' : 's'}` : ''}`,
        timestamp: ball.timestamp,
      })
    }
  }

  const completedInnings = innings.filter(item => item.status === 'completed')
  for (const item of completedInnings) {
    const inningsBalls = sortedBalls.filter(ball => ball.innings === item.inningsNumber)
    const finalBall = inningsBalls[inningsBalls.length - 1]
    if (finalBall) events.push({
      seq: finalBall.seq,
      order: 3,
      type: 'innings_complete',
      innings: item.inningsNumber,
      description: `Innings ${item.inningsNumber} completed: ${item.totalRuns}/${item.wickets}`,
      timestamp: finalBall.timestamp,
    })
  }
  if (match.status === 'completed' && sortedBalls.length) {
    const finalBall = sortedBalls[sortedBalls.length - 1]
    events.push({ seq: finalBall.seq, order: 4, type: 'match_complete', innings: finalBall.innings, description: 'Match completed', timestamp: finalBall.timestamp })
  }
  return events.sort((a, b) => a.seq - b.seq || a.order - b.order).map(({ order, ...event }) => event)
}

export function buildAdvancedAnalytics(match, innings, balls) {
  const scorecard = buildScorecard(match, innings, balls)
  const orderedBalls = [...balls].sort((a, b) => a.seq - b.seq)
  const manhattan = scorecard.innings.map(item => ({
    innings: item.inningsNumber,
    battingTeam: item.battingTeam,
    overs: item.overs.map(over => ({
      overNumber: over.overNumber,
      runs: over.runs,
      wickets: over.wickets,
    })),
  }))
  const worm = scorecard.innings.map(item => {
    let runs = 0
    let legalBalls = 0
    const points = [{ over: 0, runs: 0 }]
    for (const ball of orderedBalls.filter(delivery => delivery.innings === item.inningsNumber)) {
      runs += ball.totalRuns
      legalBalls += Number(ball.isLegalDelivery)
      points.push({ over: legalBalls / 6, runs })
    }
    return { innings: item.inningsNumber, battingTeam: item.battingTeam, points }
  })

  const partnerships = []
  for (const item of scorecard.innings) {
    const inningsBalls = orderedBalls.filter(ball => ball.innings === item.inningsNumber)
    let current = []
    let wicketNumber = 0
    const savePartnership = endedBy => {
      if (!current.length) return
      const first = current[0]
      const last = current[current.length - 1]
      const startTime = first.timestamp ? new Date(first.timestamp).getTime() : null
      const endTime = last.timestamp ? new Date(last.timestamp).getTime() : null
      partnerships.push({
        innings: item.inningsNumber,
        battingTeam: item.battingTeam,
        batters: [...new Set(current.map(ball => ball.batsman).filter(Boolean))],
        runs: current.reduce((sum, ball) => sum + ball.totalRuns, 0),
        balls: current.filter(ball => ball.extraType !== 'wide').length,
        startedOver: first.overNumber,
        endedOver: last.overNumber,
        durationSeconds: startTime !== null && endTime !== null
          ? Math.max(0, Math.round((endTime - startTime) / 1000))
          : null,
        wicketEnded: endedBy ? wicketNumber : null,
        dismissedBatter: endedBy ? (endedBy.dismissedBatsman || endedBy.batsman) : null,
      })
    }

    for (const ball of inningsBalls) {
      current.push(ball)
      if (ball.wicket) {
        wicketNumber += 1
        savePartnership(ball)
        current = []
      }
    }
    savePartnership(null)
  }

  const currentInnings = innings.find(item => item.inningsNumber === match.currentInnings)
  const currentScorecard = scorecard.innings.find(item => item.inningsNumber === match.currentInnings)
  const playerStatistics = buildPlayerStatistics(match, innings, orderedBalls)
  const target = currentInnings?.targetRuns || null
  const currentRuns = currentScorecard?.totals.runs || 0
  const currentRunRate = currentScorecard?.totals.runRate || 0

  return {
    matchId: match.matchId,
    status: match.status,
    manhattan,
    worm,
    wagonWheel: {
      available: false,
      reason: 'Shot-direction data is not recorded for persisted deliveries.',
      directions: [],
    },
    partnerships,
    fallOfWickets: scorecard.innings.map(item => ({
      innings: item.inningsNumber,
      battingTeam: item.battingTeam,
      wickets: item.fallOfWickets,
    })),
    runRate: currentInnings && currentScorecard ? {
      innings: currentInnings.inningsNumber,
      battingTeam: currentInnings.battingTeam,
      current: currentRunRate,
      required: playerStatistics.requiredRunRate,
      projectedScore: Math.round(currentRunRate * currentInnings.oversLimit),
      target,
      targetProgress: target ? {
        runs: currentRuns,
        remainingRuns: Math.max(0, target - currentRuns),
        percentage: Number(Math.min(100, currentRuns * 100 / target).toFixed(2)),
      } : null,
    } : null,
  }
}
