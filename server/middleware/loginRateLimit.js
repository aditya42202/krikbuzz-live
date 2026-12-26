const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10

export function createLoginRateLimiter({
  windowMs = WINDOW_MS,
  maxAttempts = MAX_ATTEMPTS,
  now = Date.now,
} = {}) {
  const attempts = new Map()

  return function loginRateLimit(req, res, next) {
    const key = req.ip || req.socket?.remoteAddress || 'unknown'
    const timestamp = now()
    const current = attempts.get(key)
    const bucket = current && current.expiresAt > timestamp
      ? current
      : { count: 0, expiresAt: timestamp + windowMs }

    if (bucket.count >= maxAttempts) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((bucket.expiresAt - timestamp) / 1000))))
      return res.status(429).json({ message: 'Too many login attempts. Please try again later.' })
    }

    bucket.count += 1
    attempts.set(key, bucket)
    if (attempts.size > 10000) {
      for (const [address, entry] of attempts) {
        if (entry.expiresAt <= timestamp) attempts.delete(address)
      }
    }
    next()
  }
}

export const loginRateLimit = createLoginRateLimiter()
