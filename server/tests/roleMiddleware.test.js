import test from 'node:test'
import assert from 'node:assert/strict'
import { requireRole } from '../middleware/roleMiddleware.js'

function responseHarness() {
  return {
    statusCode: null,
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

test('simulator administrator guard rejects fans and allows administrators', () => {
  const guard = requireRole('admin')
  const fanResponse = responseHarness()
  let fanContinued = false
  guard({ user: { role: 'fan' } }, fanResponse, () => { fanContinued = true })
  assert.equal(fanResponse.statusCode, 403)
  assert.equal(fanContinued, false)

  const adminResponse = responseHarness()
  let adminContinued = false
  guard({ user: { role: 'admin' } }, adminResponse, () => { adminContinued = true })
  assert.equal(adminContinued, true)
  assert.equal(adminResponse.statusCode, null)
})
