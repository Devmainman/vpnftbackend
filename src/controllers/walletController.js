import mongoose from 'mongoose'
import User from '../models/User.js'
import PaymentMethod from '../models/PaymentMethod.js'
import Deposit from '../models/Deposit.js'
import Withdrawal from '../models/Withdrawal.js'
import Transaction from '../models/Transaction.js'
import { record } from '../utils/ledger.js'
import { asyncHandler, badRequest, conflict, notFound, round } from '../utils/http.js'
import { createFee } from './nftController.js'

const MAX_PROOF_CHARS = 2_800_000 // ≈ 2 MB screenshot as a data URL
const minWithdrawal = () => Number(process.env.MIN_WITHDRAWAL || 0.01)
export const WITHDRAW_NETWORKS = ['Ethereum', 'Base', 'Polygon', 'Arbitrum']
const isEvmAddress = (a) => /^0x[a-fA-F0-9]{40}$/.test(a)

// GET /api/wallet/summary
export const summary = asyncHandler(async (req, res) => {
  const uid = req.user._id
  const [pd, pw] = await Promise.all([
    Deposit.aggregate([{ $match: { user: uid, status: 'pending' } }, { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Withdrawal.aggregate([{ $match: { user: uid, status: 'pending' } }, { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } }]),
  ])
  res.json({
    balance: round(req.user.balance),
    pendingDeposits: { total: round(pd[0]?.total || 0), count: pd[0]?.n || 0 },
    pendingWithdrawals: { total: round(pw[0]?.total || 0), count: pw[0]?.n || 0 },
    minWithdrawal: minWithdrawal(),
    createFee: createFee(),
    withdrawNetworks: WITHDRAW_NETWORKS,
  })
})

// GET /api/wallet/methods — active deposit methods
export const methods = asyncHandler(async (req, res) => {
  const items = await PaymentMethod.find({ active: true }).sort({ createdAt: 1 })
  res.json({ items: items.map((m) => m.toPublic()) })
})

// POST /api/wallet/deposits  { methodId, amount, txHash, proofImage? }
export const createDeposit = asyncHandler(async (req, res) => {
  const { methodId, proofImage } = req.body || {}
  const amount = round(Number(req.body?.amount), 6)
  const txHash = typeof req.body?.txHash === 'string' ? req.body.txHash.trim() : ''
  const errors = {}

  if (!mongoose.isValidObjectId(methodId)) errors.methodId = 'Choose a deposit method'
  const method = !errors.methodId ? await PaymentMethod.findOne({ _id: methodId, active: true }) : null
  if (!errors.methodId && !method) errors.methodId = 'That deposit method is no longer available'
  if (!Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter the amount you sent'
  else if (method && amount < method.minDeposit) errors.amount = `Minimum deposit is ${method.minDeposit} ${method.currency}`
  else if (amount > 1000) errors.amount = 'For deposits over 1,000 please contact support'
  if (!/^[A-Za-z0-9]{16,100}$/.test(txHash)) errors.txHash = 'Paste the transaction hash (ID) from your wallet'
  if (proofImage) {
    if (typeof proofImage !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(proofImage)) errors.proofImage = 'Proof must be a PNG, JPG or WEBP image'
    else if (proofImage.length > MAX_PROOF_CHARS) errors.proofImage = 'Proof image must be 2 MB or smaller'
  }
  if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields', errors)

  // The same transaction can't be claimed twice (unless an earlier claim was rejected)
  const dup = await Deposit.findOne({ txHash: new RegExp(`^${txHash}$`, 'i'), status: { $ne: 'rejected' } }).select('_id')
  if (dup) throw conflict('This transaction hash has already been submitted')

  const dep = await Deposit.create({
    user: req.user._id, method: method._id, methodName: method.name, network: method.network, address: method.address,
    amount, txHash, proofImage: proofImage || null, hasProof: !!proofImage,
  })
  res.status(201).json({ item: dep.toPublic() })
})

// GET /api/wallet/deposits
export const myDeposits = asyncHandler(async (req, res) => {
  const items = await Deposit.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100)
  res.json({ items: items.map((d) => d.toPublic()) })
})

// POST /api/wallet/withdrawals  { amount, network, address }
export const createWithdrawal = asyncHandler(async (req, res) => {
  const amount = round(Number(req.body?.amount), 6)
  const network = String(req.body?.network || '')
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : ''
  const errors = {}
  if (!Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter an amount'
  else if (amount < minWithdrawal()) errors.amount = `Minimum withdrawal is ${minWithdrawal()} ETH`
  if (!WITHDRAW_NETWORKS.includes(network)) errors.network = 'Choose a network'
  if (!isEvmAddress(address)) errors.address = 'Enter a valid wallet address (0x followed by 40 hex characters)'
  if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields', errors)

  // Hold the funds now so they can't also be spent on the marketplace
  const held = await User.findOneAndUpdate({ _id: req.user._id, balance: { $gte: amount } }, { $inc: { balance: -amount } }, { new: true })
  if (!held) throw badRequest(`Insufficient balance — you have ${round(req.user.balance)} ETH available`, { amount: 'More than your available balance' })

  const w = await Withdrawal.create({ user: req.user._id, amount, network, address })
  await record(req.user._id, 'withdrawal', -amount, { balanceAfter: held.balance, description: `Withdrawal to ${address.slice(0, 6)}…${address.slice(-4)} (${network})`, ref: w._id, status: 'pending' })
  res.status(201).json({ item: w.toPublic(), user: held.toPublic() })
})

// GET /api/wallet/withdrawals
export const myWithdrawals = asyncHandler(async (req, res) => {
  const items = await Withdrawal.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100)
  res.json({ items: items.map((w) => w.toPublic()) })
})

// POST /api/wallet/withdrawals/:id/cancel — only while still pending
export const cancelWithdrawal = asyncHandler(async (req, res) => {
  const w = await Withdrawal.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, status: 'pending' },
    { status: 'cancelled', reviewedAt: new Date() },
    { new: true },
  )
  if (!w) throw notFound('No pending withdrawal to cancel')
  const user = await refundWithdrawal(w, 'Withdrawal cancelled — funds returned')
  res.json({ item: w.toPublic(), user: user.toPublic() })
})

/** Returns held funds to the user and marks the ledger hold as settled. */
export async function refundWithdrawal(w, description) {
  const user = await User.findByIdAndUpdate(w.user, { $inc: { balance: w.amount } }, { new: true })
  await Transaction.updateOne({ ref: w._id, type: 'withdrawal' }, { status: 'completed' })
  await record(w.user, 'refund', w.amount, { balanceAfter: user.balance, description, ref: w._id })
  return user
}

// GET /api/wallet/transactions
export const transactions = asyncHandler(async (req, res) => {
  const items = await Transaction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200)
  res.json({ items: items.map((t) => t.toPublic()) })
})
