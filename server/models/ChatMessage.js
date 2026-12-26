import mongoose from 'mongoose'

const chatMessageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  matchId: { type: String, required: true },
  text: { type: String, required: true, minlength: 1, maxlength: 500 },
  moderationStatus: { type: String, required: true, enum: ['approved'], default: 'approved' },
}, { timestamps: true })

chatMessageSchema.index({ matchId: 1, createdAt: -1, _id: -1 })

export default mongoose.model('ChatMessage', chatMessageSchema)
