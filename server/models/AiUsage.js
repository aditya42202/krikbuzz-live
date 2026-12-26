import mongoose from 'mongoose'

const aiUsageSchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true },
  requests: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: false })

export default mongoose.model('AiUsage', aiUsageSchema)
