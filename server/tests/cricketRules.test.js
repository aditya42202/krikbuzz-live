import test from 'node:test'
import assert from 'node:assert/strict'
import { applyDelivery, calculateRunRate, formatOvers } from '../utils/cricketRules.js'
import { generateBall, loadOutcomeWeights } from '../utils/ballGenerator.js'

const startingInnings = {
  inningsNumber: 1,
  totalRuns: 0,
  wickets: 0,
  legalBalls: 0,
  extras: 0,
  oversLimit: 20,
  targetRuns: 0,
  currentStriker: 'Batter 1',
  currentNonStriker: 'Batter 2',
}

test('only legal deliveries advance the over and the sixth legal ball changes ends', () => {
  const illegal = applyDelivery(startingInnings, {
    runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, isLegalDelivery: false, wicket: false,
  })
  assert.equal(illegal.legalBalls, 0)
  assert.equal(illegal.overs, '0.0')
  assert.equal(illegal.totalRuns, 1)
  assert.equal(illegal.currentStriker, 'Batter 1')

  const legBye = applyDelivery(startingInnings, {
    runs: 0, extras: 1, extraType: 'leg-bye', totalRuns: 1, isLegalDelivery: true, wicket: false,
  })
  assert.equal(legBye.currentStriker, 'Batter 2')

  const sixBalls = Array.from({ length: 6 }).reduce(innings => applyDelivery(innings, {
    runs: 0, extras: 0, totalRuns: 0, isLegalDelivery: true, wicket: false,
  }), startingInnings)
  assert.equal(sixBalls.legalBalls, 6)
  assert.equal(sixBalls.overs, '1.0')
  assert.equal(sixBalls.currentStriker, 'Batter 2')
  assert.equal(sixBalls.currentNonStriker, 'Batter 1')
})

test('extras, wickets, run rate, and innings limits are scored correctly', () => {
  const byes = applyDelivery(startingInnings, {
    runs: 0, extras: 2, extraType: 'bye', totalRuns: 2, isLegalDelivery: true, wicket: false,
  })

  test('illegal deliveries preserve legal-ball count and validate wicket exceptions', () => {
    const wideWicket = applyDelivery(startingInnings, {
      runs: 0,
      extras: 1,
      extraType: 'wide',
      totalRuns: 1,
      isLegalDelivery: false,
      wicket: true,
      wicketType: 'stumped',
      batsman: 'Batter 1',
    })
    assert.equal(wideWicket.legalBalls, 0)
    assert.equal(wideWicket.wickets, 1)
    assert.equal(wideWicket.currentStriker, 'Batter 3')

    const endOfOverWicket = applyDelivery({ ...startingInnings, legalBalls: 5 }, {
      runs: 0,
      extras: 0,
      totalRuns: 0,
      isLegalDelivery: true,
      wicket: true,
      wicketType: 'bowled',
      batsman: 'Batter 1',
    })
    assert.equal(endOfOverWicket.currentStriker, 'Batter 2')
    assert.equal(endOfOverWicket.currentNonStriker, 'Batter 3')
  })

  test('scoring rejects inconsistent totals and illegal extra representations', () => {
    assert.throws(() => applyDelivery(startingInnings, {
      runs: 2, extras: 1, totalRuns: 2, isLegalDelivery: true,
    }), /must equal batter runs plus extras/)
    assert.throws(() => applyDelivery(startingInnings, {
      runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, isLegalDelivery: true,
    }), /must be illegal/)
    assert.throws(() => applyDelivery(startingInnings, {
      runs: 0,
      extras: 1,
      extraType: 'no-ball',
      totalRuns: 1,
      isLegalDelivery: false,
      wicket: true,
      wicketType: 'bowled',
    }), /not valid on this illegal delivery/)
  })
  assert.equal(byes.extras, 2)
  assert.equal(byes.totalRuns, 2)
  assert.equal(byes.runRate, 12)

  const wicket = applyDelivery({ ...startingInnings, wickets: 9, legalBalls: 119 }, {
    runs: 0, extras: 0, totalRuns: 0, isLegalDelivery: true, wicket: true,
  })
  assert.equal(wicket.wickets, 10)
  assert.equal(wicket.status, 'completed')
  assert.equal(formatOvers(125), '20.5')
  assert.equal(calculateRunRate(0, 0), 0)
})

test('a chase completes immediately on reaching its target', () => {
  const innings = applyDelivery({
    ...startingInnings,
    inningsNumber: 2,
    totalRuns: 5,
    legalBalls: 3,
    targetRuns: 6,
  }, { runs: 1, extras: 0, totalRuns: 1, isLegalDelivery: true, wicket: false })
  assert.equal(innings.totalRuns, 6)
  assert.equal(innings.status, 'completed')
})

test('weighted generator creates legal and extra deliveries with consistent totals', () => {
  const weightOptions = { ...loadOutcomeWeights(), wide: 1, single: 0, dot: 0, double: 0, triple: 0, four: 0, six: 0, noBall: 0, bye: 0, legBye: 0, wicket: 0 }
  const wide = generateBall(startingInnings, { random: () => 0.5, weights: weightOptions })
  assert.equal(wide.extraType, 'wide')
  assert.equal(wide.isLegalDelivery, false)
  assert.equal(wide.totalRuns, wide.runs + wide.extras)
  assert.equal(wide.overNumber, 0)
  assert.equal(wide.ballNumber, 1)
})
