import { api } from './api.js'

export const matchService = {
  list: async config => (await api.get('/api/matches', config)).data.matches,
  balls: async (matchId, since = 0, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/balls`, { ...config, params: { since } })
  ).data.balls,
  scorecard: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/scorecard`, config)
  ).data.scorecard,
  players: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/players`, config)
  ).data.statistics,
  overs: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/overs`, config)
  ).data.overs,
  timeline: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/timeline`, config)
  ).data.events,
  history: async config => (await api.get('/api/matches/history', config)).data.matches,
}
