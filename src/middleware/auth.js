import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { asyncHandler, unauthorized } from '../utils/http.js'

export const signToken = (user) =>
  jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' })

/** Requires a valid "Authorization: Bearer <token>" header; sets req.user. */
export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) throw unauthorized()
  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    throw unauthorized('Your session has expired — please log in again')
  }
  const user = await User.findById(payload.sub)
  if (!user) throw unauthorized('Account not found — please log in again')
  req.user = user
  next()
})
