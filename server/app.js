import express from 'express'
import cors from 'cors'
import authRoutes from './routes/authRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import { errorMiddleware } from './middleware/errorMiddleware.js'

export function createApp() {
  const app = express()
  app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }))
  app.use(express.json({ limit: '1mb' }))
  app.use('/api/health', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use(errorMiddleware)
  return app
}
