const DEFAULT_WEIGHTS = Object.freeze({
  dot: 0.32,
  single: 0.28,
  double: 0.13,
  triple: 0.02,
  four: 0.1,
  six: 0.04,
  wide: 0.04,
  noBall: 0.025,
  bye: 0.015,
  legBye: 0.015,
  wicket: 0.015,
})

const OUTCOMES = Object.keys(DEFAULT_WEIGHTS)

export function loadOutcomeWeights(value = process.env.SIMULATOR_OUTCOME_WEIGHTS) {
  if (!value) return DEFAULT_WEIGHTS

  let overrides
  try {
    overrides = JSON.parse(value)
  } catch {
    throw new Error('SIMULATOR_OUTCOME_WEIGHTS must be a JSON object of outcome weights')
  }
  if (!overrides || Array.isArray(overrides) || typeof overrides !== 'object') {
    throw new Error('SIMULATOR_OUTCOME_WEIGHTS must be a JSON object of outcome weights')
  }

  const weights = { ...DEFAULT_WEIGHTS, ...overrides }
  for (const [outcome, weight] of Object.entries(weights)) {
    if (!OUTCOMES.includes(outcome) || !Number.isFinite(weight) || weight < 0) {
      throw new Error(`Invalid simulator outcome weight: ${outcome}`)
    }
  }
  if (OUTCOMES.reduce((sum, outcome) => sum + weights[outcome], 0) <= 0) {
    throw new Error('At least one simulator outcome weight must be greater than zero')
  }
  return weights
}

function chooseOutcome(random, weights) {
  const totalWeight = OUTCOMES.reduce((sum, outcome) => sum + weights[outcome], 0)
  let choice = random() * totalWeight
  for (const outcome of OUTCOMES) {
    choice -= weights[outcome]
    if (choice < 0) return outcome
  }
  return OUTCOMES[OUTCOMES.length - 1]
}

export function generateBall(innings, { random = Math.random, weights = loadOutcomeWeights() } = {}) {
  const outcome = chooseOutcome(random, weights)
  const legalBalls = innings.legalBalls
  const overNumber = Math.floor(legalBalls / 6)
  const ballNumber = (legalBalls % 6) + 1
  const bowlerNumber = (overNumber % 5) + 1
  const ball = {
    overNumber,
    ballNumber,
    batsman: innings.currentStriker || 'Batter 1',
    bowler: `Bowler ${bowlerNumber}`,
    runs: 0,
    extras: 0,
    extraType: '',
    totalRuns: 0,
    wicket: false,
    wicketType: '',
    isLegalDelivery: true,
  }
  let eventText

  switch (outcome) {
    case 'single':
    case 'double':
    case 'triple':
      ball.runs = { single: 1, double: 2, triple: 3 }[outcome]
      eventText = `${ball.runs} run${ball.runs === 1 ? '' : 's'}`
      break
    case 'four':
    case 'six':
      ball.runs = outcome === 'four' ? 4 : 6
      eventText = `${ball.runs}, ${outcome === 'four' ? 'driven along the ground' : 'launched over the boundary'}`
      break
    case 'wide':
      ball.extras = 1
      ball.extraType = 'wide'
      ball.isLegalDelivery = false
      eventText = 'wide, called by the umpire'
      break
    case 'noBall':
      ball.extras = 1
      ball.extraType = 'no-ball'
      ball.isLegalDelivery = false
      eventText = 'no-ball, an extra run to the batting side'
      break
    case 'bye':
    case 'legBye':
      ball.extras = random() < 0.8 ? 1 : 2
      ball.extraType = outcome === 'bye' ? 'bye' : 'leg-bye'
      eventText = `${ball.extras} ${outcome === 'bye' ? 'bye' : 'leg-bye'}${ball.extras === 1 ? '' : 's'}`
      break
    case 'wicket':
      ball.wicket = true
      ball.wicketType = 'bowled'
      ball.dismissedBatsman = ball.batsman
      eventText = 'bowled him! The batter is out'
      break
    default:
      eventText = 'no run'
  }

  ball.totalRuns = ball.runs + ball.extras
  ball.commentary = `${ball.bowler} to ${ball.batsman}, ${eventText}.`
  return ball
}
