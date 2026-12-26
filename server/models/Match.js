import mongoose from 'mongoose'

const matchSchema = new mongoose.Schema({
  matchId: { type: String, required: true, unique: true, trim: true, index: true },
  provider: { type: String, enum: ['demo', 'official'], default: 'demo', index: true },
  providerMatchId: { type: String, default: '', index: true },
  providerSeriesId: { type: String, default: '' },
  lastSyncAt: { type: Date },
  syncStatus: { type: String, enum: ['idle', 'synced', 'failed'], default: 'idle' },
  syncError: { type: String, default: '' },
  title: { type: String, required: true, trim: true },
  teamA: { type: String, required: true, trim: true },
  teamB: { type: String, required: true, trim: true },
  venue: { type: String, required: true, trim: true },
  status: { type: String, enum: ['upcoming', 'live', 'completed'], default: 'upcoming', index: true },
  currentInnings: { type: Number, min: 1, max: 2, default: 1 },
  currentOver: { type: Number, min: 0, default: 0 },
  currentBall: { type: Number, min: 0, max: 5, default: 0 },
  totalRuns: { type: Number, min: 0, default: 0 },
  totalWickets: { type: Number, min: 0, max: 10, default: 0 },
  totalOvers: { type: Number, min: 1, default: 20 },
  battingTeam: { type: String, required: true },
  bowlingTeam: { type: String, required: true },
  tossWinner: { type: String, default: '' },
  tossDecision: { type: String, enum: ['bat', 'bowl', ''], default: '' },
  legalBalls: { type: Number, min: 0, default: 0 },
  overs: { type: String, default: '0.0' },
  runRate: { type: Number, min: 0, default: 0 },
  extras: { type: Number, min: 0, default: 0 },
  lastBallSeq: { type: Number, min: 0, default: 0 },
}, { timestamps: true })

matchSchema.index({ status: 1, updatedAt: -1 })

export default mongoose.model('Match', matchSchema)
