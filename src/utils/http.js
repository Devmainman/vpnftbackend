/** Error with an HTTP status that the error handler turns into a JSON response. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details)
export const unauthorized = (msg = 'Please log in to continue') => new HttpError(401, msg)
export const forbidden = (msg = 'You do not have permission to do that') => new HttpError(403, msg)
export const notFound = (msg = 'Not found') => new HttpError(404, msg)
export const conflict = (msg) => new HttpError(409, msg)

/** Wraps an async route handler so thrown errors reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export const round = (n, d = 4) => +Number(n).toFixed(d)
