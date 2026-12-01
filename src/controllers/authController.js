import User from '../models/User.js'
import { signToken } from '../middleware/auth.js'
import { asyncHandler, badRequest, conflict, unauthorized } from '../utils/http.js'

const clean = (v) => (typeof v === 'string' ? v.trim() : '')

function validatePassword(pw) {
  if (pw.length < 8) return 'Password must be at least 8 characters'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must include at least one letter and one number'
  return null
}

// POST /api/auth/signup  { username, email, password }
export const signup = asyncHandler(async (req, res) => {
  const username = clean(req.body.username).toLowerCase()
  const email = clean(req.body.email).toLowerCase()
  const password = typeof req.body.password === 'string' ? req.body.password : ''

  const errors = {}
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) errors.username = 'Use 3–24 letters, numbers, dots or underscores'
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Enter a valid email address'
  const pwError = validatePassword(password)
  if (pwError) errors.password = pwError
  if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields', errors)

  const taken = await User.findOne({ $or: [{ email }, { username }] }).select('email username')
  if (taken) {
    throw conflict(taken.email === email ? 'An account with that email already exists' : 'That username is taken')
  }

  const user = new User({ username, email, displayName: clean(req.body.displayName).slice(0, 32) })
  await user.setPassword(password)
  user.lastLoginAt = new Date()
  await user.save()

  res.status(201).json({ token: signToken(user), user: user.toPublic() })
})

// POST /api/auth/login  { email (or username), password }
export const login = asyncHandler(async (req, res) => {
  const id = clean(req.body.email).toLowerCase()
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  if (!id || !password) throw badRequest('Enter your email and password')

  const user = await User.findOne(id.includes('@') ? { email: id } : { username: id }).select('+password')
  // Same message whether the account exists or not, so emails can't be probed
  if (!user || !(await user.checkPassword(password))) throw unauthorized('Incorrect email or password')

  user.lastLoginAt = new Date()
  await user.save()
  res.json({ token: signToken(user), user: user.toPublic() })
})

// GET /api/auth/me
export const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toPublic() })
})
