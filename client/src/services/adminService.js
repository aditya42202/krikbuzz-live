import { api } from './api.js'

export const adminService = {
  monitoring: async config => (await api.get('/api/admin/monitoring', config)).data,
  users: async config => (await api.get('/api/admin/users', config)).data.users,
  updateUserStatus: async (id, isActive) => (
    await api.patch(`/api/admin/users/${encodeURIComponent(id)}/status`, { isActive })
  ).data.user,
  controlSimulator: async (matchId, action) => (
    await api.post(`/api/matches/${encodeURIComponent(matchId)}/simulate`, { action })
  ).data,
}
