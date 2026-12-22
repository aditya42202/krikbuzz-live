import 'dotenv/config'
import http from 'node:http'
import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { attachWebSocketServer } from './websocket/websocketServer.js'
import User from './models/User.js'

const port = Number(process.env.PORT || 5000)
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is required.')
  process.exit(1)
}
const app = createApp()
const server = http.createServer(app)
attachWebSocketServer(server)

try {
  const connected = await connectDatabase(process.env.MONGODB_URI)
  if (!connected) console.warn('MONGODB_URI is not set; API auth database is unavailable.')
  else if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const email = process.env.ADMIN_EMAIL.trim().toLowerCase()
    const existing = await User.findOne({ email })
    if (!existing) {
      await User.create({
        name: 'Administrator',
        email,
        password: process.env.ADMIN_PASSWORD,
        role: 'admin',
      })
      console.log('Provisioned secure admin account.')
    } else if (existing.role !== 'admin') {
      existing.role = 'admin'
      await existing.save()
      console.log('Updated configured account role to admin.')
    }
  }
} catch (error) {
  console.error('Database connection failed:', error.message)
}

server.listen(port, () => console.log(`Krikbuzz Live API listening on http://localhost:${port}`))
