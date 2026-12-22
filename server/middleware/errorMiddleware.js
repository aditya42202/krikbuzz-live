export function errorMiddleware(error, req, res, next) {
  console.error(error)
  if (error?.code === 11000) {
    return res.status(409).json({ message: 'Email already registered' })
  }
  if (error?.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(error.errors)[0]?.message || 'Invalid request' })
  }
  res.status(error.status || 500).json({
    message: error.status ? error.message : 'Internal server error',
  })
}
