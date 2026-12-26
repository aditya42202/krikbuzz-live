import mongoose from 'mongoose'

const ballSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  innings: { type: Number, required: true, min: 1, max: 2 },
  seq: { type: Number, required: true, min: 1 },
  overNumber: { type: Number, required: true, min: 0 },
  ballNumber: { type: Number, required: true, min: 1, max: 6 },
  batsman: { type: String, required: true },
  bowler: { type: String, required: true },
  runs: { type: Number, required: true, min: 0, default: 0 },
  extras: { type: Number, required: true, min: 0, default: 0 },
  extraType: { type: String, enum: ['', 'wide', 'no-ball', 'bye', 'leg-bye'], default: '' },
  totalRuns: { type: Number, required: true, min: 0 },
  wicket: { type: Boolean, default: false },
  wicketType: { type: String, default: '' },
  dismissedBatsman: { type: String, default: '' },
  isLegalDelivery: { type: Boolean, required: true, default: true },
  commentary: { type: String, default: '' },
  aiCommentary: { type: String, default: '' },
  aiCommentaryStatus: {
    type: String,
    enum: ['pending', 'generating', 'generated', 'failed', 'unavailable'],
    default: 'pending',
  },
  timestamp: { type: Date, default: Date.now },
}, { timestamps: true })

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true })
ballSchema.index({ matchId: 1, innings: 1, seq: 1 })
ballSchema.index({ matchId: 1, innings: 1, overNumber: 1 })

export default mongoose.model('Ball', ballSchema)
