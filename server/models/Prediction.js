import mongoose from 'mongoose'

const predictionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  matchId: { type: String, required: true },
  innings: { type: Number, required: true, min: 1, max: 2 },
  over: { type: Number, required: true, min: 0 },
  bucket: { type: String, required: true, enum: ['0-5', '6-10', '11+'] },
  status: { type: String, required: true, enum: ['locked', 'scored'], default: 'locked' },
  points: { type: Number, min: 0, max: 10, default: 0 },
  actualRuns: { type: Number, min: 0 },
  scoredAt: { type: Date },
}, { timestamps: true })

predictionSchema.index({ userId: 1, matchId: 1, innings: 1, over: 1 }, { unique: true })
predictionSchema.index({ matchId: 1, status: 1, innings: 1, over: 1 })

export default mongoose.model('Prediction', predictionSchema)
