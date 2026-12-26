import test from 'node:test'
import assert from 'node:assert/strict'
import { BallSimulator } from '../services/ballSimulator.js'

function createSimulatorHarness({ failApplyOnce = false, failSaveOnce = false, state: existingState } = {}) {
  const state = existingState || {
    match: { matchId: 'demo', status: 'live', currentInnings: 1, lastBallSeq: 0 },
    innings: { matchId: 'demo', inningsNumber: 1, legalBalls: 0, currentStriker: 'Batter 1' },
    balls: new Map(),
    processed: [],
    broadcasted: [],
    failApplyOnce: false,
    failSaveOnce: false,
  }
  state.failApplyOnce = failApplyOnce
  state.failSaveOnce = failSaveOnce
  const simulator = new BallSimulator({
    loadMatch: async () => ({ ...state.match }),
    loadInnings: async () => ({ ...state.innings }),
    findBall: async (_matchId, seq) => state.balls.get(seq) || null,
    saveBall: async ball => {
      if (state.failSaveOnce) {
        state.failSaveOnce = false
        throw new Error('Temporary ball persistence failure')
      }
      if (state.balls.has(ball.seq)) {
        const error = new Error('Duplicate ball sequence')
        error.code = 11000
        throw error
      }
      state.balls.set(ball.seq, { ...ball })
      return { ...ball }
    },
    applyPersistedBall: async (_match, ball) => {
      if (state.applyGate) {
        state.notifyApplyStarted?.()
        await state.applyGate
      }
      if (state.failApplyOnce) {
        state.failApplyOnce = false
        throw new Error('Temporary scoreboard storage failure')
      }
      state.processed.push(ball.seq)
      state.match.lastBallSeq = ball.seq
    },
    onPersistedBall: ball => {
      assert.equal(state.match.lastBallSeq, ball.seq)
      state.broadcasted.push(ball.seq)
    },
    makeBall: () => ({
      overNumber: 0,
      ballNumber: 1,
      batsman: 'Batter 1',
      bowler: 'Bowler 1',
      runs: 1,
      extras: 0,
      totalRuns: 1,
      wicket: false,
      wicketType: '',
      isLegalDelivery: true,
      commentary: 'A generated delivery',
    }),
    intervalMs: 2500,
    logger: { error() {} },
  })
  return { simulator, state }
}

test('one simulator instance per match is enforced and balls persist in sequence', async () => {
  const { simulator } = createSimulatorHarness()
  assert.deepEqual(simulator.start('demo'), { status: 'started' })
  assert.deepEqual(simulator.start('demo'), { status: 'already_running' })
  simulator.stop('demo')

  const deterministicHarness = createSimulatorHarness()
  const { state } = deterministicHarness
  assert.deepEqual(await deterministicHarness.simulator.tick('demo'), { status: 'ball_processed', seq: 1 })
  assert.deepEqual(await deterministicHarness.simulator.tick('demo'), { status: 'ball_processed', seq: 2 })
  assert.deepEqual([...state.balls.keys()], [1, 2])
  assert.deepEqual(state.processed, [1, 2])
  assert.deepEqual(state.broadcasted, [1, 2])
})

test('a persisted ball is retried rather than duplicated after scoreboard failure', async () => {
  const { simulator, state } = createSimulatorHarness({ failApplyOnce: true })
  await assert.rejects(simulator.tick('demo'), /Temporary scoreboard storage failure/)
  assert.equal(state.balls.size, 1)
  assert.equal(state.match.lastBallSeq, 0)
  assert.deepEqual(state.broadcasted, [])

  assert.deepEqual(await simulator.tick('demo'), { status: 'ball_processed', seq: 1 })
  assert.equal(state.balls.size, 1)
  assert.deepEqual(state.processed, [1])
  assert.deepEqual(state.broadcasted, [1])
})

test('a persisted but unprocessed ball is recovered by a fresh simulator instance', async () => {
  const firstProcess = createSimulatorHarness({ failApplyOnce: true })
  await assert.rejects(firstProcess.simulator.tick('demo'), /Temporary scoreboard storage failure/)

  const restartedProcess = createSimulatorHarness({ state: firstProcess.state })
  assert.deepEqual(await restartedProcess.simulator.tick('demo'), { status: 'ball_processed', seq: 1 })
  assert.equal(firstProcess.state.balls.size, 1)
  assert.deepEqual(firstProcess.state.processed, [1])
})

test('failed persistence is retried without advancing the sequence', async () => {
  const { simulator, state } = createSimulatorHarness({ failSaveOnce: true })
  await assert.rejects(simulator.tick('demo'), /Temporary ball persistence failure/)
  assert.equal(state.balls.size, 0)
  assert.equal(state.match.lastBallSeq, 0)
  assert.deepEqual(await simulator.tick('demo'), { status: 'ball_processed', seq: 1 })
  assert.deepEqual([...state.balls.keys()], [1])
})

test('overlapping ticks do not persist a second ball for the same match', async () => {
  let releaseApply
  let notifyApplyStarted
  const applyGate = new Promise(resolve => { releaseApply = resolve })
  const applyStarted = new Promise(resolve => { notifyApplyStarted = resolve })
  const { simulator, state } = createSimulatorHarness()
  state.applyGate = applyGate
  state.notifyApplyStarted = notifyApplyStarted

  const firstTick = simulator.tick('demo')
  await applyStarted
  assert.deepEqual(await simulator.tick('demo'), { status: 'in_progress' })
  assert.equal(state.balls.size, 1)
  releaseApply()
  assert.deepEqual(await firstTick, { status: 'ball_processed', seq: 1 })
})

test('the simulator does not create balls for a completed match', async () => {
  const { simulator, state } = createSimulatorHarness()
  state.match.status = 'completed'
  assert.deepEqual(await simulator.tick('demo'), { status: 'completed' })
  assert.equal(state.balls.size, 0)
})

test('a started simulator stops itself when its match is already completed', async () => {
  const { simulator, state } = createSimulatorHarness()
  state.match.status = 'completed'
  assert.deepEqual(simulator.start('demo'), { status: 'started' })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(simulator.isRunning('demo'), false)
  assert.equal(state.balls.size, 0)
})

test('all match timers can be stopped during server shutdown', () => {
  const { simulator } = createSimulatorHarness()
  simulator.start('demo')
  simulator.start('other')
  simulator.stopAll()
  assert.equal(simulator.isRunning('demo'), false)
  assert.equal(simulator.isRunning('other'), false)
})
