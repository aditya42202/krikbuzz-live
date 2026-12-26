import { api } from './api.js'

export const matchService = {
  list: async config => (await api.get('/api/matches', config)).data.matches,
  balls: async (matchId, since = 0, config, limit = 100) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/balls`, { ...config, params: { since, limit } })
  ).data.balls,
  scorecard: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/scorecard`, config)
  ).data.scorecard,
  analytics: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/analytics`, config)
  ).data.analytics,
  players: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/players`, config)
  ).data.statistics,
  overs: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/overs`, config)
  ).data.overs,
  timeline: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/timeline`, config)
  ).data.events,
  ai: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/ai`, config)
  ).data,
  ask: async (matchId, question, config) => (
    await api.post(`/api/matches/${encodeURIComponent(matchId)}/ask`, { question }, config)
  ).data.answer,
  history: async config => (await api.get('/api/matches/history', config)).data.matches,
  predictions: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/predictions`, config)
  ).data.predictions,
  myPredictions: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`, config)
  ).data,
  predict: async (matchId, prediction, config) => (
    await api.post(`/api/matches/${encodeURIComponent(matchId)}/predictions`, prediction, config)
  ).data.prediction,
  leaderboard: async (matchId, params = {}, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`, { ...config, params })
  ).data,
  myLeaderboardRank: async (matchId, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/leaderboard/me`, config)
  ).data.rank,
  chat: async (matchId, params = {}, config) => (
    await api.get(`/api/matches/${encodeURIComponent(matchId)}/chat`, { ...config, params })
  ).data,
  sendChat: async (matchId, text, config) => (
    await api.post(`/api/matches/${encodeURIComponent(matchId)}/chat`, { text }, config)
  ).data.message,
}
