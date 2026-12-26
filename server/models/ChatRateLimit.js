import mongoose from 'mongoose'

const chatRateLimitSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  timestamps: { type: [Date], default: [] },
  accepted: { type: Boolean, default: false },
}, { timestamps: false })

export default mongoose.model('ChatRateLimit', chatRateLimitSchema)
