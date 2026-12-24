import User from '../models/User.js'
import { signAccessToken } from '../utils/jwt.js'
import { isValidEmail, normalizeEmail, validatePassword } from '../services/authService.js'

function publicUser(user) {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role }
}

export function validateSignupInput(body = {}) {
  const { name, email, password } = body && typeof body === 'object' ? body : {}
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return { message: 'Name, email and password are required' }
  }

  const normalizedName = name.trim()
  const normalizedEmail = normalizeEmail(email)
  if (normalizedName.length < 2 || normalizedName.length > 80) {
    return { message: 'Name must be between 2 and 80 characters' }
  }
  if (!isValidEmail(normalizedEmail)) return { message: 'Please enter a valid email address' }
  if (!validatePassword(password)) {
    return { message: 'Password must be 8 to 72 UTF-8 bytes' }
  }

  return { name: normalizedName, email: normalizedEmail, password }
}

export async function signup(req, res, next) {
  try {
    const input = validateSignupInput(req.body)
    if (input.message) return res.status(400).json({ message: input.message })
    const { name, email, password } = input
    const existing = await User.findOne({ email })
    if (existing) return res.status(409).json({ message: 'Email already registered' })

    const user = await User.create({ name, email, password, role: 'fan' })
    const token = signAccessToken(user, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN)
    res.status(201).json({ token, user: publicUser(user) })
  } catch (error) { next(error) }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {}
    if (typeof email !== 'string' || !isValidEmail(normalizeEmail(email))
      || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Valid email and password are required' })
    }
    const user = await User.findOne({ email: normalizeEmail(email), isActive: true }).select('+password')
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
