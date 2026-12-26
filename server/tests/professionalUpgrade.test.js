import test from 'node:test'
import assert from 'node:assert/strict'
import { CricketDataProvider } from '../services/cricketDataProvider.js'

test('provider-independent cricket adapter normalizes official matches without creating demo data', () => {
  const provider = new CricketDataProvider({
    CRICKET_API_BASE_URL: 'https://provider.example/api',
    CRICKET_API_KEY: 'test-key',
  })
  const normalized = provider.normalizeMatch({
    id: 'ODI-2026-001',
    name: 'National A vs National B',
    teams: [{ name: 'National A' }, { name: 'National B' }],
    status: 'IN_PROGRESS',
    venue: 'Central Stadium',
    totalOvers: 50,
  })

  assert.equal(normalized.provider, 'official')
  assert.equal(normalized.providerMatchId, 'ODI-2026-001')
  assert.equal(normalized.matchId, 'official-ODI-2026-001')
  assert.equal(normalized.status, 'live')
  assert.equal(normalized.teamA, 'National A')
  assert.equal(normalized.teamB, 'National B')
})

test('cricket provider fails closed until a real provider is configured', async () => {
  const provider = new CricketDataProvider({ CRICKET_API_BASE_URL: '', CRICKET_API_KEY: '' })
  await assert.rejects(
    () => provider.fetchMatches(),
    error => error.status === 503,
  )
})

test('provider normalization rejects matches without usable provider identity or teams', () => {
  const provider = new CricketDataProvider({ CRICKET_API_BASE_URL: 'https://provider.example' })
  assert.equal(provider.normalizeMatch({ id: '', teams: [{ name: 'A' }, { name: 'B' }] }), null)
  assert.equal(provider.normalizeMatch({ id: '123', teams: [{ name: 'A' }] }), null)
})
