import mongoose from 'mongoose'

const depositSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    method: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentMethod', required: true },
    methodName: String,
    network: String,
    address: String, // platform address shown to the user at the time of deposit
    amount: { type: Number, required: true, min: 0 },
    txHash: { type: String, required: true, trim: true },
    proofImage: { type: String, default: null, select: false }, // optional screenshot (data URL)
    hasProof: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    adminNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: Date,
  },
  { timestamps: true },
)

depositSchema.methods.toPublic = function () {
  const o = this.toObject()
  return {
    id: o._id.toString(), methodName: o.methodName, network: o.network, address: o.address,
    amount: o.amount, txHash: o.txHash, hasProof: o.hasProof, status: o.status, adminNote: o.adminNote,
    createdAt: o.createdAt, reviewedAt: o.reviewedAt || null,
  }
}

export default mongoose.model('Deposit', depositSchema)
