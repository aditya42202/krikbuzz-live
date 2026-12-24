import { Router } from 'express'
import mongoose from 'mongoose'

const router = Router()
router.get('/', (req, res) => {
  const readyState = mongoose.connection.readyState
  const database = ['disconnected', 'connected', 'connecting', 'disconnecting'][readyState] || 'unknown'
  res.json({
    status: 'ok',
    backend: 'ok',
    database,
    uptimeSeconds: Math.floor(process.uptime()),
  })
})
export default router
