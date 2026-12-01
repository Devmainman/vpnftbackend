import User from '../models/User.js'
import PaymentMethod from '../models/PaymentMethod.js'
import Deposit from '../models/Deposit.js'
import Withdrawal from '../models/Withdrawal.js'
import Transaction from '../models/Transaction.js'
import { record } from '../utils/ledger.js'
import { refundWithdrawal } from './walletController.js'
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../utils/http.js'

export const requireAdmin = (req, res, next) => (req.user?.role === 'admin' ? next() : next(forbidden('Admins only')))

const withUser = (doc, u) => ({ ...doc.toPublic(), user: u ? { id: u._id.toString(), username: u.username, email: u.email } : null })
const note = (v) => (typeof v === 'string' ? v.trim().slice(0, 300) : '')

// GET /api/admin/stats
export const stats = asyncHandler(async (req, res) => {
  const [users, pendingDeposits, pendingWithdrawals] = await Promise.all([
    User.countDocuments(),
    Deposit.countDocuments({ status: 'pending' }),
    Withdrawal.countDocuments({ status: 'pending' }),
  ])
  res.json({ users, pendingDeposits, pendingWithdrawals })
})

/* ---------- Deposits ---------- */

// GET /api/admin/deposits?status=pending
export const listDeposits = asyncHandler(async (req, res) => {
  const filter = req.query.status && req.query.status !== 'all' ? { status: req.query.status } : {}
  const items = await Deposit.find(filter).sort({ createdAt: -1 }).limit(200).populate('user', 'username email')
  res.json({ items: items.map((d) => withUser(d, d.user)) })
})

// GET /api/admin/deposits/:id — includes the proof screenshot
export const getDeposit = asyncHandler(async (req, res) => {
  const d = await Deposit.findById(req.params.id).select('+proofImage').populate('user', 'username email')
  if (!d) throw notFound('Deposit not found')
  res.json({ item: { ...withUser(d, d.user), proofImage: d.proofImage || null } })
})

// PATCH /api/admin/deposits/:id  { status: 'approved' | 'rejected', note? }
export const reviewDeposit = asyncHandler(async (req, res) => {
  const { status } = req.body || {}
  if (!['approved', 'rejected'].includes(status)) throw badRequest('Status must be approved or rejected')
  // Only a pending deposit can be decided — prevents crediting twice
  const d = await Deposit.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { status, adminNote: note(req.body.note), reviewedBy: req.user._id, reviewedAt: new Date() },
    { new: true },
  )
  if (!d) throw conflict('This deposit has already been reviewed')
  if (status === 'approved') {
    const user = await User.findByIdAndUpdate(d.user, { $inc: { balance: d.amount } }, { new: true })
    await record(d.user, 'deposit', d.amount, { balanceAfter: user.balance, description: `Deposit via ${d.methodName} (${d.network})`, ref: d._id })
  }
  const u = await User.findById(d.user).select('username email')
  res.json({ item: withUser(d, u) })
})

/* ---------- Withdrawals ---------- */

// GET /api/admin/withdrawals?status=pending
export const listWithdrawals = asyncHandler(async (req, res) => {
  const filter = req.query.status && req.query.status !== 'all' ? { status: req.query.status } : {}
  const items = await Withdrawal.find(filter).sort({ createdAt: -1 }).limit(200).populate('user', 'username email')
  res.json({ items: items.map((w) => withUser(w, w.user)) })
})

// PATCH /api/admin/withdrawals/:id  { status: 'approved' | 'rejected', payoutTxHash?, note? }
export const reviewWithdrawal = asyncHandler(async (req, res) => {
  const { status } = req.body || {}
  if (!['approved', 'rejected'].includes(status)) throw badRequest('Status must be approved or rejected')
  const payoutTxHash = typeof req.body.payoutTxHash === 'string' ? req.body.payoutTxHash.trim() : ''
  if (status === 'approved' && !/^[A-Za-z0-9]{16,100}$/.test(payoutTxHash)) {
    throw badRequest('Send the funds first, then paste the payout transaction hash', { payoutTxHash: 'Payout transaction hash is required to approve' })
  }
  const w = await Withdrawal.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { status, payoutTxHash, adminNote: note(req.body.note), reviewedBy: req.user._id, reviewedAt: new Date() },
    { new: true },
  )
  if (!w) throw conflict('This withdrawal has already been reviewed or cancelled')
  if (status === 'approved') await Transaction.updateOne({ ref: w._id, type: 'withdrawal' }, { status: 'completed' })
  else await refundWithdrawal(w, `Withdrawal rejected${w.adminNote ? ` — ${w.adminNote}` : ''} — funds returned`)
  const u = await User.findById(w.user).select('username email')
  res.json({ item: withUser(w, u) })
})

/* ---------- Payment methods ---------- */

const methodFields = (b) => {
  const out = {}
  for (const k of ['name', 'network', 'currency', 'address', 'instructions']) if (typeof b[k] === 'string') out[k] = b[k].trim()
  if (b.minDeposit !== undefined) out.minDeposit = Number(b.minDeposit)
  if (typeof b.active === 'boolean') out.active = b.active
  return out
}

// GET /api/admin/payment-methods
export const listMethods = asyncHandler(async (req, res) => {
  const items = await PaymentMethod.find().sort({ createdAt: 1 })
  res.json({ items: items.map((m) => m.toPublic()) })
})

// POST /api/admin/payment-methods
export const createMethod = asyncHandler(async (req, res) => {
  const m = await PaymentMethod.create(methodFields(req.body || {}))
  res.status(201).json({ item: m.toPublic() })
})

// PATCH /api/admin/payment-methods/:id
export const updateMethod = asyncHandler(async (req, res) => {
  const m = await PaymentMethod.findByIdAndUpdate(req.params.id, methodFields(req.body || {}), { new: true, runValidators: true })
  if (!m) throw notFound('Payment method not found')
  res.json({ item: m.toPublic() })
})

// DELETE /api/admin/payment-methods/:id — past deposits keep their own copy of the address
export const deleteMethod = asyncHandler(async (req, res) => {
  const m = await PaymentMethod.findByIdAndDelete(req.params.id)
  if (!m) throw notFound('Payment method not found')
  res.json({ ok: true })
})
