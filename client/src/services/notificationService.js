import { api } from './api.js'

export const notificationService = {
  list: async () => (await api.get('/api/notifications')).data,
  markRead: async id => (await api.patch(`/api/notifications/${encodeURIComponent(id)}/read`)).data,
}
