import test from 'node:test'
import assert from 'node:assert/strict'
import User from '../models/User.js'
import { login, signup, validateSignupInput } from '../controllers/authController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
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
  } finally {
    User.findOne = originalFindOne
    User.create = originalCreate
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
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
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-secret-for-auth-contract'
  const user = {
    _id: 'fan-id',
    name: 'Fan User',
    email: 'fan@example.com',
    role: 'fan',
    comparePassword: async password => password === 'secure-password',
  }
  User.findOne = () => ({ select: async () => user })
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

    user.comparePassword = async () => false
    const rejectedResponse = responseHarness()
    await login({
      body: { email: 'fan@example.com', password: 'wrong-password' },
    }, rejectedResponse, error => { throw error })
    assert.equal(rejectedResponse.statusCode, 401)
    assert.deepEqual(rejectedResponse.body, { message: 'Invalid email or password' })
  } finally {
    User.findOne = originalFindOne
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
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
