import mongoose from 'mongoose'

export async function connectDatabase(uri) {
  if (!uri) return false
  await mongoose.connect(uri)
  console.log(`MongoDB connected: ${mongoose.connection.host}`)

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected')
  })
  mongoose.connection.on('error', error => {
    console.error('MongoDB connection error:', error.message)
  })
  return true
}
