import { createHash, randomBytes } from 'node:crypto'

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export function isValidEmail(email) {
  return typeof email === 'string'
    && email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validatePassword(password) {
  return typeof password === 'string'
    && password.length >= 8
    && Buffer.byteLength(password, 'utf8') <= 72
}

export function createRefreshToken() {
  return randomBytes(48).toString('hex')
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex')
}
