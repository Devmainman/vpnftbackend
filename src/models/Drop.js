import mongoose from 'mongoose'

const dropSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  name: String,
  supply: Number,
  minted: Number,
  price: Number,
  maxPerWallet: Number,
  previewSeeds: [Number],
  phases: [{ name: String, price: Number, status: String, note: String, _id: false }],
  endsAt: Date,
  creatorKey: String,
})

dropSchema.methods.toPublic = function () {
  const o = this.toObject()
  return {
    id: o.slug, name: o.name, supply: o.supply, minted: o.minted, price: o.price, maxPerWallet: o.maxPerWallet,
    previewSeeds: o.previewSeeds, phases: o.phases, endsAt: new Date(o.endsAt).getTime(), creatorId: o.creatorKey,
  }
}

export default mongoose.model('Drop', dropSchema)
