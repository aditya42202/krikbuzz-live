import mongoose from 'mongoose'

mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected')
})
mongoose.connection.on('error', () => {
  console.error('MongoDB connection error')
})

export async function connectDatabase(uri) {
  if (!uri) throw new Error('MONGODB_URI is required')
  if (mongoose.connection.readyState === 1) return true
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE || 10),
  })
  console.log(`MongoDB connected: ${mongoose.connection.host}`)
  return true
}
