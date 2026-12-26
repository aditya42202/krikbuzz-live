import jwt from 'jsonwebtoken'

export function signAccessToken(user, secret, expiresIn = '15m') {
  return jwt.sign({
    sub: user._id,
    role: user.role,
    tokenVersion: user.tokenVersion || 0,
  }, secret, { expiresIn })
}

export function verifyAccessToken(token, secret) {
  return jwt.verify(token, secret)
}
