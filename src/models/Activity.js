import mongoose from 'mongoose'

const activitySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['Bought', 'Sold', 'Bid', 'Minted', 'Created', 'Listed', 'Unlisted'], required: true },
    nft: { type: mongoose.Schema.Types.ObjectId, ref: 'Nft' },
    nftName: String,
    seed: Number,
    art: String,
    price: { type: Number, default: null },
  },
  { timestamps: true },
)

activitySchema.methods.toPublic = function () {
  return {
    id: this._id.toString(), kind: this.kind, itemId: this.nft?.toString(), name: this.nftName,
    seed: this.seed, art: this.art, price: this.price, at: this.createdAt.getTime(),
  }
}

export default mongoose.model('Activity', activitySchema)
