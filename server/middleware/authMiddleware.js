import { verifyAccessToken } from '../utils/jwt.js'
import User from '../models/User.js'

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ message: 'Authentication required' })
  try {
    const payload = verifyAccessToken(header.slice(7), process.env.JWT_SECRET)
    const user = await User.findById(payload.sub)
    if (!user || !user.isActive) return res.status(401).json({ message: 'Invalid or expired session' })
    if ((payload.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({ message: 'Invalid or expired session' })
    }
    req.userId = user._id
    req.user = user
    next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Invalid or expired session' })
    }
    next(error)
  }
}
