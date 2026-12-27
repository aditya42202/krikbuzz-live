import test from 'node:test'
import assert from 'node:assert/strict'
import User from '../models/User.js'
import { login, logout, refresh, signup, validateSignupInput } from '../controllers/authController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { createLoginRateLimiter } from '../middleware/loginRateLimit.js'
import { hashRefreshToken } from '../services/authService.js'
import { provisionConfiguredAdmin } from '../services/adminProvisioning.js'
import jwt from 'jsonwebtoken'

function responseHarness() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    cookie(name, value, options) {
      this.cookieValue = { name, value, options }
      return this
    },
    clearCookie(name, options) {
      this.clearedCookie = { name, options }
      return this
    },
    set(name, value) {
      this.headers = { ...this.headers, [name]: value }
      return this
    },
  }
}

test('signup validates fields, normalizes email, and ignores client-supplied roles', () => {
  const valid = validateSignupInput({
    name: '  Cricket Fan  ',
    email: ' FAN@EXAMPLE.COM ',
    password: 'secure-password',
    role: 'admin',
  })
  assert.deepEqual(valid, {
    name: 'Cricket Fan',
    email: 'fan@example.com',
    password: 'secure-password',
  })
  assert.equal(validateSignupInput(null).message, 'Name, email and password are required')
  assert.equal(validateSignupInput({ name: 'A', email: 'fan@example.com', password: 'password123' }).message,
    'Name must be between 2 and 80 characters')
  assert.equal(validateSignupInput({ name: 'Fan', email: 'bad-email', password: 'password123' }).message,
    'Please enter a valid email address')
  assert.equal(validateSignupInput({ name: 'Fan', email: 'fan@example.com', password: 'short' }).message,
    'Password must be 8 to 72 UTF-8 bytes')
  assert.equal(validateSignupInput({
    name: 'Fan',
    email: 'fan@example.com',
    password: 'é'.repeat(37),
  }).message, 'Password must be 8 to 72 UTF-8 bytes')
})

test('signup returns a token and safe fan information', async () => {
  const originalFindOne = User.findOne
  const originalCreate = User.create
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  User.findOne = async () => null
  User.create = async user => ({ ...user, _id: 'fan-id' })
  try {
    const response = responseHarness()
    await signup({
      body: { name: 'Fan User', email: ' FAN@EXAMPLE.COM ', password: 'secure-password', role: 'admin' },
    }, response, error => { throw error })
    assert.equal(response.statusCode, 201)
    assert.equal(typeof response.body.token, 'string')
    assert.deepEqual(response.body.user, {
      id: 'fan-id',
      name: 'Fan User',
      email: 'fan@example.com',
      role: 'fan',
    })
    assert.equal('password' in response.body.user, false)
    assert.equal(response.cookieValue.name, 'krikbuzz-refresh')
    assert.equal(response.cookieValue.options.httpOnly, true)
    assert.equal(response.cookieValue.options.sameSite, 'strict')
  } finally {
    User.findOne = originalFindOne
    User.create = originalCreate
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

test('production signup uses a secure cross-site refresh cookie', async () => {
  const originalFindOne = User.findOne
  const originalCreate = User.create
  const previousSecret = process.env.JWT_SECRET
  const previousNodeEnv = process.env.NODE_ENV
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  process.env.NODE_ENV = 'production'
  User.findOne = async () => null
  User.create = async user => ({ ...user, _id: 'fan-id' })
  try {
    const response = responseHarness()
    await signup({
      body: { name: 'Fan User', email: 'fan@example.com', password: 'secure-password' },
    }, response, error => { throw error })
    assert.equal(response.cookieValue.options.secure, true)
    assert.equal(response.cookieValue.options.sameSite, 'none')
  } finally {
    User.findOne = originalFindOne
    User.create = originalCreate
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
  }
})

test('signup returns conflict for an already registered email', async () => {
  const originalFindOne = User.findOne
  const originalCreate = User.create
  User.findOne = async () => ({ _id: 'existing-id' })
  User.create = async () => assert.fail('duplicate accounts must not be created')
  try {
    const response = responseHarness()
    await signup({
      body: { name: 'Fan User', email: 'fan@example.com', password: 'secure-password' },
    }, response, error => { throw error })
    assert.equal(response.statusCode, 409)
    assert.deepEqual(response.body, { message: 'Email already registered' })
  } finally {
    User.findOne = originalFindOne
    User.create = originalCreate
  }
})

test('login returns safe user data and uses one invalid-credentials response', async () => {
  const originalFindOne = User.findOne
  const originalFindOneAndUpdate = User.findOneAndUpdate
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  const user = {
    _id: 'fan-id',
    name: 'Fan User',
    email: 'fan@example.com',
    role: 'fan',
    tokenVersion: 0,
    comparePassword: async password => password === 'secure-password',
  }
  User.findOne = () => ({ select: async () => user })
  User.findOneAndUpdate = async () => user
  try {
    const successfulResponse = responseHarness()
    await login({
      body: { email: ' FAN@EXAMPLE.COM ', password: 'secure-password' },
    }, successfulResponse, error => { throw error })
    assert.equal(successfulResponse.statusCode, 200)
    assert.deepEqual(successfulResponse.body.user, {
      id: 'fan-id',
      name: 'Fan User',
      email: 'fan@example.com',
      role: 'fan',
    })
    assert.equal(successfulResponse.cookieValue.options.httpOnly, true)

    user.comparePassword = async () => false
    const rejectedResponse = responseHarness()
    await login({
      body: { email: 'fan@example.com', password: 'wrong-password' },
    }, rejectedResponse, error => { throw error })
    assert.equal(rejectedResponse.statusCode, 401)
    assert.deepEqual(rejectedResponse.body, { message: 'Invalid email or password' })
  } finally {
    User.findOne = originalFindOne
    User.findOneAndUpdate = originalFindOneAndUpdate
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

test('refresh rotates the stored refresh token and rejects reuse', async () => {
  const originalFindOne = User.findOne
  const originalFindOneAndUpdate = User.findOneAndUpdate
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  const oldRefreshToken = 'a'.repeat(96)
  const user = {
    _id: 'fan-id',
    name: 'Fan User',
    email: 'fan@example.com',
    role: 'fan',
    tokenVersion: 3,
  }
  let storedHash = hashRefreshToken(oldRefreshToken)
  User.findOne = async query => query.refreshTokenHash === storedHash ? user : null
  User.findOneAndUpdate = async (query, update) => {
    if (query.refreshTokenHash !== storedHash) return null
    storedHash = update.$set.refreshTokenHash
    return user
  }
  try {
    const response = responseHarness()
    await refresh({
      headers: { cookie: `other=value; krikbuzz-refresh=${oldRefreshToken}` },
    }, response, error => { throw error })
    assert.equal(response.statusCode, 200)
    assert.equal(response.cookieValue.name, 'krikbuzz-refresh')
    assert.notEqual(hashRefreshToken(oldRefreshToken), storedHash)
    assert.equal(jwt.verify(response.body.token, process.env.JWT_SECRET).tokenVersion, 3)

    const reused = responseHarness()
    await refresh({ headers: { cookie: `krikbuzz-refresh=${oldRefreshToken}` } }, reused, error => { throw error })
    assert.equal(reused.statusCode, 401)
    assert.equal(reused.clearedCookie.name, 'krikbuzz-refresh')
  } finally {
    User.findOne = originalFindOne
    User.findOneAndUpdate = originalFindOneAndUpdate
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

test('logout revokes existing access tokens and clears the refresh cookie', async () => {
  const originalFindByIdAndUpdate = User.findByIdAndUpdate
  let update
  User.findByIdAndUpdate = async (_id, changes) => { update = changes }
  try {
    const response = responseHarness()
    await logout({ userId: 'fan-id' }, response, error => { throw error })
    assert.deepEqual(update, {
      $inc: { tokenVersion: 1 },
      $unset: { refreshTokenHash: 1, refreshTokenExpiresAt: 1 },
    })
    assert.equal(response.clearedCookie.name, 'krikbuzz-refresh')
    assert.deepEqual(response.body, { message: 'Logged out successfully' })
  } finally {
    User.findByIdAndUpdate = originalFindByIdAndUpdate
  }
})

test('authentication rejects missing, malformed, and expired JWTs without database access', async () => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  const callMiddleware = async authorization => {
    const response = responseHarness()
    let continued = false
    await requireAuth({ headers: authorization ? { authorization } : {} }, response, () => {
      continued = true
    })
    return { response, continued }
  }
  try {
    const missing = await callMiddleware()
    assert.equal(missing.response.statusCode, 401)
    const malformed = await callMiddleware('Bearer not-a-token')
    assert.equal(malformed.response.statusCode, 401)
    const expiredToken = jwt.sign({ sub: 'fan-id' }, process.env.JWT_SECRET, { expiresIn: '-1s' })
    const expired = await callMiddleware(`Bearer ${expiredToken}`)
    assert.equal(expired.response.statusCode, 401)
    assert.equal(expired.continued, false)
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

test('authentication rejects access tokens invalidated by logout', async () => {
  const originalFindById = User.findById
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  User.findById = async () => ({ isActive: true, tokenVersion: 4 })
  try {
    const token = jwt.sign({ sub: 'fan-id', tokenVersion: 3 }, process.env.JWT_SECRET)
    const response = responseHarness()
    let continued = false
    await requireAuth({ headers: { authorization: `Bearer ${token}` } }, response, () => {
      continued = true
    })
    assert.equal(response.statusCode, 401)
    assert.equal(continued, false)
  } finally {
    User.findById = originalFindById
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

test('login rate limiter enforces a per-client window and then expires the window', () => {
  let timestamp = 1000
  const limit = createLoginRateLimiter({ windowMs: 10000, maxAttempts: 2, now: () => timestamp })
  const call = () => {
    const response = responseHarness()
    let continued = false
    limit({ ip: '192.0.2.1' }, response, () => { continued = true })
    return { response, continued }
  }
  assert.equal(call().continued, true)
  assert.equal(call().continued, true)
  const blocked = call()
  assert.equal(blocked.continued, false)
  assert.equal(blocked.response.statusCode, 429)
  assert.equal(blocked.response.headers['Retry-After'], '10')
  timestamp += 10001
  assert.equal(call().continued, true)
})

test('admin provisioning refuses to promote an existing fan with an unverified password', async () => {
  const account = {
    role: 'fan',
    comparePassword: async () => false,
    save: async () => assert.fail('an unverified account must not be changed'),
  }
  const UserModel = {
    findOne: () => ({ select: async () => account }),
    create: async () => assert.fail('existing account must not be recreated'),
  }

  await assert.rejects(
    provisionConfiguredAdmin(UserModel, 'fan@example.com', 'secure-password'),
    error => error.code === 'ADMIN_BOOTSTRAP_MISMATCH',
  )
  assert.equal(account.role, 'fan')
})

test('admin provisioning creates an admin only from complete valid configuration', async () => {
  let created
  const UserModel = {
    findOne: () => ({ select: async () => null }),
    create: async user => { created = user },
  }
  const provisioned = await provisionConfiguredAdmin(UserModel, ' ADMIN@EXAMPLE.COM ', 'secure-password')
  assert.equal(provisioned, true)
  assert.deepEqual(created, {
    name: 'Administrator',
    email: 'admin@example.com',
    password: 'secure-password',
    role: 'admin',
  })
  await assert.rejects(provisionConfiguredAdmin(UserModel, 'admin@example.com', ''), /must be configured together/)
})
