import mongoose from 'mongoose'

const inningsSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  inningsNumber: { type: Number, required: true, min: 1, max: 2 },
  battingTeam: { type: String, required: true },
  bowlingTeam: { type: String, required: true },
  totalRuns: { type: Number, min: 0, default: 0 },
  wickets: { type: Number, min: 0, max: 10, default: 0 },
  legalBalls: { type: Number, min: 0, default: 0 },
  overs: { type: String, default: '0.0' },
  runRate: { type: Number, min: 0, default: 0 },
  extras: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['not_started', 'in_progress', 'completed'], default: 'not_started' },
  oversLimit: { type: Number, min: 1, default: 20 },
  targetRuns: { type: Number, min: 0, default: 0 },
  currentStriker: { type: String, default: 'Batter 1' },
  currentNonStriker: { type: String, default: 'Batter 2' },
  lastProcessedSeq: { type: Number, min: 0, default: 0 },
  aiSummaryStatus: {
    type: String,
    enum: ['pending', 'generating', 'generated', 'failed', 'unavailable'],
    default: 'pending',
  },
  aiSummaryHighlights: { type: [String], default: [] },
  aiSummaryGeneratedAt: { type: Date, default: null },
}, { timestamps: true })

inningsSchema.index({ matchId: 1, inningsNumber: 1 }, { unique: true })
inningsSchema.index({ matchId: 1, status: 1 })

export default mongoose.model('Innings', inningsSchema)
