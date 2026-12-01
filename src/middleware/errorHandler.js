import mongoose from 'mongoose'

export function notFoundRoute(req, res) {
  res.status(404).json({ message: `No route for ${req.method} ${req.originalUrl}` })
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Malformed JSON body
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Request body is not valid JSON' })
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large' })
  // Bad Mongo id in the URL
  if (err instanceof mongoose.Error.CastError) return res.status(404).json({ message: 'Not found' })
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ message: Object.values(err.errors)[0]?.message || 'Invalid data' })
  }
  // Unique index (e.g. email already registered)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value'
    return res.status(409).json({ message: `That ${field} is already in use` })
  }
  const status = err.status || 500
  if (status >= 500) console.error(err)
  res.status(status).json({
    message: status >= 500 ? 'Something went wrong on our side — please try again' : err.message,
    ...(err.details ? { details: err.details } : {}),
  })
}
