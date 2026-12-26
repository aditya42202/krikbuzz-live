import Match from '../models/Match.js'

export class CricketDataProvider {
  constructor(env = process.env) {
    this.baseUrl = env.CRICKET_API_BASE_URL || ''
    this.apiKey = env.CRICKET_API_KEY || ''
  }

  get isConfigured() {
    return Boolean(this.baseUrl)
  }

  async fetchMatches() {
    if (!this.isConfigured) {
      const error = new Error('Real cricket data provider is not configured')
      error.status = 503
      throw error
    }
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/matches`)
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) {
      const error = new Error(`Cricket provider returned HTTP ${response.status}`)
      error.status = response.status === 429 ? 429 : 502
      throw error
    }
    const payload = await response.json()
    const matches = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.matches)
        ? payload.matches
        : Array.isArray(payload.data)
          ? payload.data
          : []
    return matches.map(match => this.normalizeMatch(match)).filter(Boolean)
  }

  normalizeMatch(match) {
    const providerMatchId = String(match.providerMatchId || match.id || match.matchId || '').trim()
    if (!providerMatchId) return null
    const teamA = String(match.teamA || match.teams?.[0]?.name || match.team_a || '').trim()
    const teamB = String(match.teamB || match.teams?.[1]?.name || match.team_b || '').trim()
    if (!teamA || !teamB) return null
    const statusRaw = String(match.status || match.matchStatus || 'upcoming').toLowerCase()
    const status = statusRaw.includes('live') || statusRaw.includes('progress')
      ? 'live'
      : statusRaw.includes('complete') || statusRaw.includes('result') || statusRaw.includes('finished')
        ? 'completed'
        : 'upcoming'
    const matchId = `official-${providerMatchId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}`
    return {
      matchId,
      provider: 'official',
      providerMatchId,
      providerSeriesId: String(match.seriesId || match.series?.id || ''),
      title: String(match.title || match.name || `${teamA} vs ${teamB}`).trim(),
      teamA,
      teamB,
      venue: String(match.venue || match.venueName || 'Venue unavailable').trim(),
      status,
      totalOvers: Math.max(1, Math.min(50, Number(match.totalOvers || match.overs || 20) || 20)),
      battingTeam: String(match.battingTeam || teamA),
      bowlingTeam: String(match.bowlingTeam || teamB),
      tossWinner: String(match.tossWinner || ''),
      tossDecision: ['bat', 'bowl'].includes(String(match.tossDecision).toLowerCase())
        ? String(match.tossDecision).toLowerCase()
        : '',
      lastSyncAt: new Date(),
      syncStatus: 'synced',
      syncError: '',
    }
  }

  async sync() {
    const matches = await this.fetchMatches()
    const saved = []
    for (const normalized of matches) {
      const match = await Match.findOneAndUpdate(
        { matchId: normalized.matchId },
        { $set: normalized },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true },
      )
      saved.push(match)
    }
    return { count: saved.length, matches: saved }
  }
}
