import jwt from 'jsonwebtoken'

export function signAccessToken(user, secret, expiresIn = '7d') {
  return jwt.sign({ sub: user._id, role: user.role }, secret, { expiresIn })
}

export function verifyAccessToken(token, secret) {
  return jwt.verify(token, secret)
}
