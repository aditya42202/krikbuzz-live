import mongoose from 'mongoose'

const activitySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, enum: ['profile_updated', 'follow', 'prediction', 'match_share', 'post', 'post_like', 'post_comment'] },
  text: { type: String, required: true, maxlength: 500 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  visibility: { type: String, enum: ['public', 'private'], default: 'public' },
}, { timestamps: true })

activitySchema.index({ userId: 1, createdAt: -1 })

export default mongoose.model('Activity', activitySchema)
