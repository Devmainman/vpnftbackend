import mongoose from 'mongoose'

/** The amount is taken from the balance when requested (held) and refunded if rejected or cancelled. */
const withdrawalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    network: { type: String, required: true },
    address: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending', index: true },
    payoutTxHash: { type: String, default: '' }, // filled in by the admin who sent the funds
    adminNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: Date,
  },
  { timestamps: true },
)

withdrawalSchema.methods.toPublic = function () {
  const o = this.toObject()
  return {
    id: o._id.toString(), amount: o.amount, network: o.network, address: o.address, status: o.status,
    payoutTxHash: o.payoutTxHash, adminNote: o.adminNote, createdAt: o.createdAt, reviewedAt: o.reviewedAt || null,
  }
}

export default mongoose.model('Withdrawal', withdrawalSchema)
