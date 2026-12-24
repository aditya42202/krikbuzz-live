import { isValidEmail, normalizeEmail, validatePassword } from './authService.js'

export function validateAdminConfiguration(email, password) {
  if (!email && !password) return null
  if (!email || !validatePassword(password) || !isValidEmail(normalizeEmail(email))) {
    throw new Error('ADMIN_EMAIL and a valid ADMIN_PASSWORD must be configured together')
  }
  return { email: normalizeEmail(email), password }
}

export async function provisionConfiguredAdmin(UserModel, email, password) {
  const configuration = validateAdminConfiguration(email, password)
  if (!configuration) return false

  const { email: normalizedEmail, password: configuredPassword } = configuration
  const existing = await UserModel.findOne({ email: normalizedEmail }).select('+password')
  if (!existing) {
    await UserModel.create({
      name: 'Administrator',
      email: normalizedEmail,
      password: configuredPassword,
      role: 'admin',
    })
    console.log('Provisioned configured administrator account.')
    return true
  }
  if (existing.role === 'admin') return false
  if (!(await existing.comparePassword(configuredPassword))) {
    const error = new Error('Configured administrator credentials do not match the existing account')
    error.code = 'ADMIN_BOOTSTRAP_MISMATCH'
    throw error
  }

  existing.role = 'admin'
  await existing.save()
  console.log('Promoted account after verifying configured administrator credentials.')
  return true
}
