import mongoose from 'mongoose'

/** A platform wallet users can deposit to. Managed by admins; never seeded with placeholder addresses. */
const paymentMethodSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 40 },
    network: { type: String, required: [true, 'Network is required'], trim: true, maxlength: 30 },
    currency: { type: String, default: 'ETH', trim: true, uppercase: true, maxlength: 10 },
    address: { type: String, required: [true, 'Deposit address is required'], trim: true, maxlength: 120 },
    minDeposit: { type: Number, default: 0.01, min: 0 },
    instructions: { type: String, trim: true, maxlength: 500, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
)

paymentMethodSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(), name: this.name, network: this.network, currency: this.currency,
    address: this.address, minDeposit: this.minDeposit, instructions: this.instructions, active: this.active,
  }
}

export default mongoose.model('PaymentMethod', paymentMethodSchema)
