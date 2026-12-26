import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bucketForRuns,
  createPrediction,
  getLeaderboard,
  pointsForPrediction,
  scoreCompletedOver,
} from '../services/predictionService.js'
import { consumeRateLimit, createChatMessage, validateChatText } from '../services/chatService.js'
import { moderateMessage } from '../services/moderationService.js'
import { ADDITIONAL_LIVE_MATCHES } from '../services/matchService.js'

test('adds three unique additional live match fixtures', () => {
  assert.equal(ADDITIONAL_LIVE_MATCHES.length, 3)
  assert.equal(new Set(ADDITIONAL_LIVE_MATCHES.map(match => match.matchId)).size, 3)
  assert.equal(ADDITIONAL_LIVE_MATCHES.every(match =>
    match.matchId && match.title && match.teamA && match.teamB && match.venue),
  true)
})

test('maps actual over totals to the prediction buckets', () => {
  assert.equal(bucketForRuns(0), '0-5')
  assert.equal(bucketForRuns(5), '0-5')
  assert.equal(bucketForRuns(6), '6-10')
  assert.equal(bucketForRuns(10), '6-10')
  assert.equal(bucketForRuns(11), '11+')
})

test('scores exact, adjacent, and incorrect prediction buckets', () => {
  assert.equal(pointsForPrediction('6-10', 8), 10)
  assert.equal(pointsForPrediction('0-5', 8), 3)
  assert.equal(pointsForPrediction('11+', 8), 3)
  assert.equal(pointsForPrediction('11+', 13), 10)
  assert.equal(pointsForPrediction('6-10', 13), 3)
  assert.equal(pointsForPrediction('0-5', 13), 0)
  assert.throws(() => pointsForPrediction('invalid', 8), /Invalid prediction bucket/)
})

function predictionModels({ started = false, duplicate = false } = {}) {
  const calls = []
  return {
    calls,
    Match: {
      findOne(filter) {
        calls.push(['match', filter])
        return { lean: async () => ({ status: 'live', currentInnings: 2 }) }
      },
    },
    Innings: {
      findOne(filter) {
        calls.push(['innings', filter])
        return { lean: async () => ({ status: 'in_progress', legalBalls: 6 }) }
      },
    },
    Ball: {
      async exists(filter) {
        calls.push(['ball', filter])
        return started
      },
    },
    Prediction: {
      async create(prediction) {
        calls.push(['create', prediction])
        if (duplicate) throw Object.assign(new Error('duplicate'), { code: 11000 })
        return prediction
      },
    },
  }
}

test('accepts a prediction for the current unstarted over and preserves innings association', async () => {
  const models = predictionModels()
  const result = await createPrediction({
    userId: 'fan1',
    matchId: 'demo',
    innings: 2,
    over: 1,
    bucket: '6-10',
    models,
  })
  assert.equal(result.status, 201)
  assert.deepEqual(result.prediction, {
    userId: 'fan1', matchId: 'demo', innings: 2, over: 1, bucket: '6-10',
  })
  assert.deepEqual(models.calls.find(([type]) => type === 'innings')[1], {
    matchId: 'demo', inningsNumber: 2,
  })
})

test('rejects invalid buckets, started overs, and duplicate predictions', async () => {
  const invalid = await createPrediction({
    userId: 'fan1', matchId: 'demo', innings: 2, over: 1, bucket: 'anything', models: predictionModels(),
  })
  assert.equal(invalid.status, 400)
  const started = await createPrediction({
    userId: 'fan1', matchId: 'demo', innings: 2, over: 1, bucket: '0-5', models: predictionModels({ started: true }),
  })
  assert.equal(started.status, 409)
  const duplicate = await createPrediction({
    userId: 'fan1', matchId: 'demo', innings: 2, over: 1, bucket: '0-5', models: predictionModels({ duplicate: true }),
  })
  assert.equal(duplicate.status, 409)
})

test('scores completed over predictions once and publishes updates only after scoring', async () => {
  const records = [
    { _id: 'exact', bucket: '6-10', status: 'locked' },
    { _id: 'adjacent', bucket: '0-5', status: 'locked' },
    { _id: 'wrong', bucket: '11+', status: 'locked' },
  ]
  const events = []
  const models = {
    Ball: {
      async aggregate() { return [{ runs: 8 }] },
    },
    Prediction: {
      find() { return { lean: async () => records.filter(record => record.status === 'locked') } },
      findOneAndUpdate(filter, update) {
        const record = records.find(item => item._id === filter._id && item.status === filter.status)
        if (!record) return { lean: async () => null }
        Object.assign(record, update.$set)
        return { lean: async () => record }
      },
    },
  }
  const params = {
    matchId: 'demo',
    innings: 1,
    over: 0,
    models,
    loadLeaderboard: async () => ({ total: 3, leaderboard: [] }),
    publish: async event => events.push(event),
  }
  const result = await scoreCompletedOver(params)
  assert.deepEqual(result, { actualRuns: 8, scored: true })
  assert.deepEqual(records.map(record => record.points), [10, 3, 3])
  assert.deepEqual(records.map(record => record.actualRuns), [8, 8, 8])
  assert.deepEqual(events.map(event => event.type), ['prediction_result', 'leaderboard_update'])

  const retryResult = await scoreCompletedOver(params)
  assert.deepEqual(retryResult, { actualRuns: 8, scored: false })
  assert.equal(events.length, 2)
})

test('leaderboard uses a stable tie break and returns only projected public fan fields', async () => {
  let pipeline
  const models = {
    Match: { async exists() { return true } },
    User: { collection: { name: 'users' } },
    Prediction: {
      async aggregate(value) {
        pipeline = value
        return [{ metadata: [{ total: 3 }], rows: [{ userId: 'fan', name: 'Fan', points: 10 }] }]
      },
    },
  }
  const result = await getLeaderboard({ matchId: 'demo', limit: 1, offset: 2, userId: 'fan', models })
  assert.deepEqual(result.leaderboard, [{ rank: 3, userId: 'fan', name: 'Fan', points: 10 }])
  assert.deepEqual(
    pipeline.find(stage => stage.$setWindowFields)?.$setWindowFields.sortBy,
    { rankSortKey: 1 },
  )
  assert.deepEqual(
    pipeline.find(stage => stage.$set?.rankSortKey)?.$set.rankSortKey,
    {
      points: { $multiply: ['$points', -1] },
      exactPredictions: { $multiply: ['$exactPredictions', -1] },
      correctPredictions: { $multiply: ['$correctPredictions', -1] },
      userId: '$_id',
    },
  )
  assert.equal(pipeline.some(stage => stage.$lookup?.pipeline?.some(item => item.$project?.email)), false)
  assert.equal(pipeline.at(-1).$facet.currentUser.some(stage => stage.$match?.userId === 'fan'), true)
})

test('validates chat text length and whitespace-only messages', () => {
  assert.equal(validateChatText('  '), 'Message cannot be empty')
  assert.equal(validateChatText('a'.repeat(501)), 'Message cannot exceed 500 characters')
  assert.equal(validateChatText('a'.repeat(500)), null)
})

test('enforces a persistent rolling five-message window', async () => {
  const state = new Map()
  let updateOptions
  const model = {
    async findOneAndUpdate({ userId }, pipeline, options) {
      updateOptions = options
      const current = state.get(userId) || []
      const cutoff = pipeline[0].$set.timestamps.$filter.cond.$gt[1]
      const recent = current.filter(timestamp => timestamp > cutoff)
      const now = pipeline[1].$set.timestamps.$cond[1].$concatArrays[1][0]
      const accepted = recent.length < 5
      if (accepted) recent.push(now)
      state.set(userId, recent)
      return { accepted }
    },
  }
  const start = new Date('2026-01-01T00:00:00.000Z')
  for (let index = 0; index < 5; index += 1) {
    assert.equal(await consumeRateLimit('fan1', start, model), true)
  }
  assert.equal(await consumeRateLimit('fan1', new Date(start.getTime() + 1000), model), false)
  assert.equal(await consumeRateLimit('fan1', new Date(start.getTime() + 10001), model), true)
  assert.equal(updateOptions.updatePipeline, true)
  assert.equal(updateOptions.returnDocument, 'after')
})

function chatModels() {
  const calls = []
  return {
    calls,
    Match: { async exists() { calls.push('match'); return true } },
    ChatMessage: {
      async create(message) {
        calls.push('save')
        return { _id: { toString: () => 'message1' }, createdAt: new Date(), ...message }
      },
    },
    User: {
      findById() {
        return { select: () => ({ lean: async () => ({ _id: { toString: () => 'fan1' }, name: 'Fan' }) }) }
      },
    },
  }
}

test('enforces chat rate limiting before moderation and rejects moderated messages without saving or broadcasting', async () => {
  const rateLimitedModels = chatModels()
  let moderationCalls = 0
  const rateLimited = await createChatMessage({
    userId: 'fan1',
    matchId: 'demo',
    text: 'message',
    models: rateLimitedModels,
    checkRateLimit: async () => false,
    moderate: async () => { moderationCalls += 1; return { approved: true } },
  })
  assert.equal(rateLimited.status, 429)
  assert.equal(moderationCalls, 0)
  assert.equal(rateLimitedModels.calls.includes('save'), false)

  const rejectedModels = chatModels()
  let broadcastCalls = 0
  const rejected = await createChatMessage({
    userId: 'fan1',
    matchId: 'demo',
    text: 'message',
    models: rejectedModels,
    checkRateLimit: async () => true,
    moderate: async () => ({ approved: false }),
    publish: async () => { broadcastCalls += 1 },
  })
  assert.equal(rejected.status, 422)
  assert.equal(rejectedModels.calls.includes('save'), false)
  assert.equal(broadcastCalls, 0)
})

test('persists approved chat before broadcasting its public message form', async () => {
  const models = chatModels()
  const broadcasts = []
  const result = await createChatMessage({
    userId: 'fan1',
    matchId: 'demo',
    text: '  Great over!  ',
    models,
    checkRateLimit: async () => true,
    moderate: async text => ({ approved: text === 'Great over!' }),
    publish: async event => broadcasts.push(event),
    now: new Date('2026-01-01T00:00:00.000Z'),
  })
  assert.equal(result.status, 201)
  assert.equal(result.message.name, 'Fan')
  assert.equal(result.message.text, 'Great over!')
  assert.deepEqual(models.calls, ['match', 'save'])
  assert.equal(broadcasts[0].type, 'chat')
  assert.equal(broadcasts[0].message.id, 'message1')
})

test('moderation classifies chat through the shared Gemini service', async () => {
  let prompt
  let options
  const result = await moderateMessage('A great over', {
    generate: async (value, config) => {
      prompt = JSON.parse(value)
      options = config
      return '{"approved":true}'
    },
  })
  assert.deepEqual(result, { approved: true })
  assert.deepEqual(prompt, { message: 'A great over' })
  assert.equal(options.responseMimeType, 'application/json')
  assert.equal(options.temperature, 0)
})

test('moderation rejects blocked content and fails closed on provider errors', async () => {
  const blocked = await moderateMessage('bad message', {
    generate: async () => '{"approved":false}',
  })
  assert.deepEqual(blocked, { approved: false })
  await assert.rejects(
    moderateMessage('some text', {
      generate: async () => { throw new Error('provider failure') },
    }),
    { status: 503 },
  )
})
