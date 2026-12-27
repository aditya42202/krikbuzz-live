import User from '../models/User.js'
import { signAccessToken } from '../utils/jwt.js'
import {
  createRefreshToken,
  hashRefreshToken,
  isValidEmail,
  normalizeEmail,
  validatePassword,
} from '../services/authService.js'

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000
const REFRESH_COOKIE = 'krikbuzz-refresh'

function refreshCookieOptions() {
  const production = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? 'none' : 'strict',
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  }
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, refreshCookieOptions())
}

function clearRefreshCookie(res) {
  const { maxAge, ...options } = refreshCookieOptions()
  res.clearCookie(REFRESH_COOKIE, options)
}

function readCookie(request, name) {
  const cookieHeader = request.headers.cookie || ''
  for (const cookie of cookieHeader.split(';')) {
    const separator = cookie.indexOf('=')
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue
    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim())
    } catch {
      return ''
    }
  }
  return ''
}

function expiresAt() {
  return new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
}

function publicUser(user) {
  const publicData = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  }
  if (user.username && typeof user._id !== 'string') publicData.username = user.username
  if (user.avatar !== undefined) publicData.avatar = user.avatar || ''
  if (user.coverPhoto !== undefined) publicData.coverPhoto = user.coverPhoto || ''
  if (user.bio !== undefined) publicData.bio = user.bio || ''
  if (user.location !== undefined) publicData.location = user.location || ''
  if (user.favouriteTeam !== undefined) publicData.favouriteTeam = user.favouriteTeam || ''
  if (user.favouritePlayer !== undefined) publicData.favouritePlayer = user.favouritePlayer || ''
  if (user.isProfilePublic !== undefined) publicData.isProfilePublic = user.isProfilePublic !== false
  return publicData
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
    const usernameBase = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9_.-]+/g, '.')
      .replace(/^[.-]+|[.-]+$/g, '')
      .slice(0, 30)
    const username = usernameBase.length >= 3 ? usernameBase : `fan${Date.now().toString().slice(-8)}`
    let uniqueUsername = username
    let suffix = 1
    while (await User.findOne({ username: uniqueUsername })) {
      const suffixText = `-${suffix++}`
      uniqueUsername = `${username.slice(0, Math.max(3, 30 - suffixText.length))}${suffixText}`
    }

    const refreshToken = createRefreshToken()
    const user = await User.create({
      name,
      username: uniqueUsername,
      email,
      password,
      role: 'fan',
      refreshTokenHash: hashRefreshToken(refreshToken),
      refreshTokenExpiresAt: expiresAt(),
    })
    const token = signAccessToken(user, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN)
    setRefreshCookie(res, refreshToken)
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
    const refreshToken = createRefreshToken()
    const tokenHash = hashRefreshToken(refreshToken)
    const refreshExpiresAt = expiresAt()
    const tokenVersionFilter = (user.tokenVersion || 0) === 0
      ? { $or: [{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }] }
      : { tokenVersion: user.tokenVersion }
    const refreshedUser = await User.findOneAndUpdate(
      { _id: user._id, isActive: true, ...tokenVersionFilter },
      { $set: { refreshTokenHash: tokenHash, refreshTokenExpiresAt: refreshExpiresAt } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!refreshedUser) {
      clearRefreshCookie(res)
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    const token = signAccessToken(refreshedUser, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN)
    setRefreshCookie(res, refreshToken)
    res.json({ token, user: publicUser(user) })
  } catch (error) { next(error) }
}

export async function refresh(req, res, next) {
  try {
    const previousToken = readCookie(req, REFRESH_COOKIE)
    if (!/^[a-f\d]{96}$/i.test(previousToken)) {
      clearRefreshCookie(res)
      return res.status(401).json({ message: 'Invalid or expired session' })
    }

    const previousHash = hashRefreshToken(previousToken)
    const user = await User.findOne({
      refreshTokenHash: previousHash,
      refreshTokenExpiresAt: { $gt: new Date() },
      isActive: true,
    })
    if (!user) {
      clearRefreshCookie(res)
      return res.status(401).json({ message: 'Invalid or expired session' })
    }

    const nextRefreshToken = createRefreshToken()
    const nextHash = hashRefreshToken(nextRefreshToken)
    const nextExpiresAt = expiresAt()
    const rotatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        refreshTokenHash: previousHash,
        refreshTokenExpiresAt: { $gt: new Date() },
        isActive: true,
      },
      { $set: { refreshTokenHash: nextHash, refreshTokenExpiresAt: nextExpiresAt } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!rotatedUser) {
      return res.status(401).json({ message: 'Invalid or expired session' })
    }

    setRefreshCookie(res, nextRefreshToken)
    res.json({
      token: signAccessToken(rotatedUser, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN),
      user: publicUser(rotatedUser),
    })
  } catch (error) { next(error) }
}

export async function logout(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.userId, {
      $inc: { tokenVersion: 1 },
      $unset: { refreshTokenHash: 1, refreshTokenExpiresAt: 1 },
    })
    clearRefreshCookie(res)
    res.json({ message: 'Logged out successfully' })
  } catch (error) { next(error) }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.userId)
    if (!user || !user.isActive) return res.status(401).json({ message: 'Invalid or expired session' })
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
}
