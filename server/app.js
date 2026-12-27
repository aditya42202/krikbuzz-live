import express from 'express'
import cors from 'cors'
import authRoutes from './routes/authRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import matchRoutes from './routes/matchRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import userRoutes from './routes/userRoutes.js'
import notificationRoutes from './routes/notificationRoutes.js'
import { errorMiddleware } from './middleware/errorMiddleware.js'
import { signup } from './controllers/authController.js'
import { getMatchHistory } from './controllers/matchController.js'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)
  const allowedOrigins = [
    'https://krikbuzz-live-eight-rho.vercel.app',
    'http://localhost:5173',
    ...(process.env.CLIENT_URL || '').split(','),
  ]
    .map(origin => origin.trim())
    .map(origin => {
      try { return new URL(origin).origin } catch { return origin }
    })
    .filter(Boolean)
    .filter((origin, index, origins) => origins.indexOf(origin) === index)
  app.use(cors({
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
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
  app.post('/api/signup', signup)
  app.get('/api/history', getMatchHistory)
  app.use('/api/matches', matchRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/users', userRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use(errorMiddleware)
  return app
}
