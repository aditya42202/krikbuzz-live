import User from '../models/User.js'
import { signAccessToken } from '../utils/jwt.js'

function publicUser(user) {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role }
}

export async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' })
    }
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' })

    const normalizedEmail = email.trim().toLowerCase()
    const existing = await User.findOne({ email: normalizedEmail })
    if (existing) return res.status(409).json({ message: 'Email already registered' })

    const user = await User.create({ name: name.trim(), email: normalizedEmail, password, role: 'fan' })
    const token = signAccessToken(user, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN)
    res.status(201).json({ token, user: publicUser(user) })
  } catch (error) { next(error) }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' })
    const user = await User.findOne({ email: email.trim().toLowerCase(), isActive: true }).select('+password')
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    const token = signAccessToken(user, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN)
    res.json({ token, user: publicUser(user) })
  } catch (error) { next(error) }
}

export function logout(req, res) {
  res.json({ message: 'Logged out successfully' })
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.userId)
    if (!user || !user.isActive) return res.status(401).json({ message: 'Invalid or expired session' })
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
}
