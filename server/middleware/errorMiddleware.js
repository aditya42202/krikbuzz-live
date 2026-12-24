export function errorMiddleware(error, req, res, next) {
  console.error('Request failed:', error?.name || 'Error')
  if (error?.code === 11000) {
    const message = error.keyPattern?.email || error.keyValue?.email
      ? 'Email already registered'
      : 'A record with that unique value already exists'
    return res.status(409).json({ message })
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON request body' })
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body is too large' })
  }
  if (error?.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(error.errors)[0]?.message || 'Invalid request' })
  }
  const status = error.status === 403 ? 403 : 500
  res.status(status).json({
    message: status === 403 ? 'Origin is not allowed' : 'Internal server error',
  })
}
