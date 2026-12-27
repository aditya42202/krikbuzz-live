import express from 'express'
import cors from 'cors'
import authRoutes from './routes/authRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import matchRoutes from './routes/matchRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import userRoutes from './routes/userRoutes.js'
import notificationRoutes from './routes/notificationRoutes.js'
import { errorMiddleware } from './middleware/errorMiddleware.js'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)
  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .map(origin => {
      try { return new URL(origin).origin } catch { return origin }
    })
    .filter(Boolean)
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
      const error = new Error('Origin is not allowed')
      error.status = 403
      callback(error)
    },
  }))
  app.use(express.json({ limit: '1mb' }))
  app.use('/api/health', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api/matches', matchRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/users', userRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use(errorMiddleware)
  return app
}
