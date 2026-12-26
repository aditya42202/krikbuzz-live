import { api } from './api.js'

export const userService = {
  publicProfile: async username => (await api.get(`/api/users/${encodeURIComponent(username)}`)).data,
  updateProfile: async profile => (await api.patch('/api/users/me/profile', profile)).data,
  uploadAvatar: async value => (await api.post('/api/users/me/avatar', { avatar: value })).data,
  uploadCover: async value => (await api.post('/api/users/me/cover', { coverPhoto: value })).data,
  follow: async id => (await api.post(`/api/users/${encodeURIComponent(id)}/follow`)).data,
  unfollow: async id => (await api.delete(`/api/users/${encodeURIComponent(id)}/follow`)).data,
  activity: async () => (await api.get('/api/users/me/activity')).data,
}
