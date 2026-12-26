import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address'],
  },
  password: { type: String, required: true, select: false, minlength: 8 },
  role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  avatar: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  tokenVersion: { type: Number, min: 0, default: 0 },
  refreshTokenHash: { type: String, select: false },
  refreshTokenExpiresAt: { type: Date, select: false },
}, { timestamps: true })

userSchema.set('toJSON', {
  transform: (document, returned) => {
    delete returned.password
    delete returned.__v
    return returned
  },
})

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return
  this.password = await bcrypt.hash(this.password, 12)
})

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password)
}

export default mongoose.model('User', userSchema)
