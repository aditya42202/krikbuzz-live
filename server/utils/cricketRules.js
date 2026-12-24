export function formatOvers(legalBalls) {
  const completedOvers = Math.floor(legalBalls / 6)
  const ballsInOver = legalBalls % 6
  return `${completedOvers}.${ballsInOver}`
}

export function calculateRunRate(totalRuns, legalBalls) {
  return legalBalls === 0 ? 0 : Number((totalRuns * 6 / legalBalls).toFixed(2))
}

export function applyDelivery(innings, ball) {
  const runs = ball.runs ?? 0
  const extras = ball.extras ?? 0
  const totalRuns = ball.totalRuns ?? runs + extras
  if (![runs, extras, totalRuns].every(value => Number.isSafeInteger(value) && value >= 0)) {
    throw new TypeError('Delivery runs and extras must be non-negative integers')
  }
  if (totalRuns !== runs + extras) {
    throw new Error('Delivery totalRuns must equal batter runs plus extras')
  }
  if (typeof ball.isLegalDelivery !== 'boolean') {
    throw new TypeError('Delivery legality must be specified')
  }
  if (['wide', 'no-ball'].includes(ball.extraType)) {
    if (ball.isLegalDelivery || extras < 1) {
      throw new Error('Wide and no-ball deliveries must be illegal and include a penalty run')
    }
  } else if (['bye', 'leg-bye'].includes(ball.extraType)) {
    if (!ball.isLegalDelivery || runs !== 0) {
      throw new Error('Byes and leg-byes must be legal deliveries without batter runs')
    }
  }
  if (ball.wicket && !ball.isLegalDelivery) {
    const legalIllegalDeliveryDismissals = ball.extraType === 'wide'
      ? ['run out', 'stumped', 'obstructing the field']
      : ['run out', 'hit the ball twice', 'obstructing the field']
    const wicketType = typeof ball.wicketType === 'string' ? ball.wicketType.toLowerCase() : ''
    if (!legalIllegalDeliveryDismissals.includes(wicketType)) {
      throw new Error(`Wicket type ${ball.wicketType || '(unspecified)'} is not valid on this illegal delivery`)
    }
  }
  const wickets = innings.wickets + (ball.wicket ? 1 : 0)
  const legalBalls = innings.legalBalls + (ball.isLegalDelivery ? 1 : 0)
  let currentStriker = innings.currentStriker
  let currentNonStriker = innings.currentNonStriker
  const penaltyRuns = ['wide', 'no-ball'].includes(ball.extraType) ? 1 : 0
  const strikeRuns = Math.max(0, runs + extras - penaltyRuns)

  if (strikeRuns % 2 === 1) {
    ;[currentStriker, currentNonStriker] = [currentNonStriker, currentStriker]
  }
  if (ball.isLegalDelivery && legalBalls > 0 && legalBalls % 6 === 0) {
    ;[currentStriker, currentNonStriker] = [currentNonStriker, currentStriker]
  }
  if (ball.wicket) {
    const dismissedBatsman = ball.dismissedBatsman || ball.batsman || innings.currentStriker
    if (dismissedBatsman === currentNonStriker) {
      currentNonStriker = `Batter ${wickets + 2}`
    } else {
      currentStriker = `Batter ${wickets + 2}`
    }
  }

  const nextRuns = innings.totalRuns + totalRuns
  const complete = wickets >= 10
    || legalBalls >= innings.oversLimit * 6
    || (innings.inningsNumber === 2 && innings.targetRuns > 0 && nextRuns >= innings.targetRuns)

  return {
    totalRuns: nextRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(nextRuns, legalBalls),
    extras: innings.extras + extras,
    currentStriker,
    currentNonStriker,
    status: complete ? 'completed' : 'in_progress',
  }
}
