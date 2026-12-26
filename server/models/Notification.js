import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, enum: ['wicket', 'boundary', 'match_start', 'match_complete', 'favourite_team', 'follow', 'prediction', 'leaderboard', 'mention', 'announcement', 'report'] },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 500 },
  link: { type: String, default: '', maxlength: 300 },
  read: { type: Boolean, default: false, index: true },
  preferences: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true })

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 })

export default mongoose.model('Notification', notificationSchema)
