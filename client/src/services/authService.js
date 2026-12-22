import { api } from './api.js'

export const authService = {
  login: async credentials => (await api.post('/api/auth/login', credentials)).data,
  signup: async details => (await api.post('/api/auth/signup', details)).data,
  me: async () => (await api.get('/api/auth/me')).data,
  logout: async () => (await api.post('/api/auth/logout')).data,
}
