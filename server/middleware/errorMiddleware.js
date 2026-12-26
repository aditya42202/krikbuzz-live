export function errorMiddleware(error, req, res, next) {
  const logFailure = status => {
    if (status >= 500) {
      const code = error?.code ? ` code=${error.code}` : ''
      console.error(`Request failed: ${req.method} ${req.path} (${error?.name || 'Error'}${code}): ${error?.message || 'Unknown error'}`)
    } else {
      console.error('Request failed:', error?.name || 'Error')
    }
  }
  if (error?.code === 11000) {
    logFailure(409)
    const message = error.keyPattern?.email || error.keyValue?.email
      ? 'Email already registered'
      : 'A record with that unique value already exists'
    return res.status(409).json({ message })
  }
  if (error?.type === 'entity.parse.failed') {
    logFailure(400)
    return res.status(400).json({ message: 'Malformed JSON request body' })
  }
  if (error?.type === 'entity.too.large') {
    logFailure(413)
    return res.status(413).json({ message: 'Request body is too large' })
  }
  if (error?.name === 'ValidationError') {
    logFailure(400)
    return res.status(400).json({ message: Object.values(error.errors)[0]?.message || 'Invalid request' })
  }
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
    ? error.status
    : 500
  logFailure(status)
  res.status(status).json({
    message: status === 403
      ? 'Origin is not allowed'
      : status === 429
        ? 'AI request limit reached. Try again later.'
      : status === 503
        ? 'Service is temporarily unavailable'
        : 'Internal server error',
  })
}
