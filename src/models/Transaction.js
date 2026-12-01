import mongoose from 'mongoose'

/**
 * Wallet ledger: one row per balance movement (positive = credit, negative = debit).
 * Deposits only appear once approved; withdrawals appear when requested (as a hold) and are
 * reversed by a matching "refund" row if rejected or cancelled.
 */
const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['deposit', 'withdrawal', 'refund', 'purchase', 'sale', 'mint'], required: true },
    amount: { type: Number, required: true }, // signed
    balanceAfter: Number,
    status: { type: String, enum: ['completed', 'pending'], default: 'completed' },
    description: String,
    ref: { type: mongoose.Schema.Types.ObjectId, default: null }, // deposit / withdrawal / nft id
  },
  { timestamps: true },
)

transactionSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(), type: this.type, amount: this.amount, balanceAfter: this.balanceAfter,
    status: this.status, description: this.description, at: this.createdAt.getTime(),
  }
}

export default mongoose.model('Transaction', transactionSchema)
