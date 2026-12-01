import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String, required: [true, 'Username is required'], unique: true, trim: true, lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'], maxlength: [24, 'Username must be 24 characters or fewer'],
      match: [/^[a-z0-9_.]+$/, 'Username can only use letters, numbers, dots and underscores'],
    },
    email: {
      type: String, required: [true, 'Email is required'], unique: true, trim: true, lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Enter a valid email address'],
    },
    password: { type: String, required: true, select: false },
    displayName: { type: String, trim: true, maxlength: 32, default: '' },
    bio: { type: String, trim: true, maxlength: 240, default: '' },
    avatarSeed: { type: Number, default: () => Math.floor(Math.random() * 1e6) },
    walletAddress: { type: String, trim: true, default: '' },
    balance: { type: Number, default: () => Number(process.env.STARTING_BALANCE || 0), min: 0 },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Nft' }],
    following: [{ type: String }], // creator keys
    mintedFromDrop: { type: Number, default: 0 },
    notify: {
      sales: { type: Boolean, default: true },
      bids: { type: Boolean, default: true },
      drops: { type: Boolean, default: false },
      newsletter: { type: Boolean, default: false },
    },
    lastLoginAt: Date,
  },
  { timestamps: true },
)

userSchema.methods.setPassword = async function (plain) {
  this.password = await bcrypt.hash(plain, 12)
}
userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.password)
}

/** Shape sent to the browser — never includes the password hash. */
userSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    username: this.username,
    email: this.email,
    displayName: this.displayName,
    bio: this.bio,
    avatarSeed: this.avatarSeed,
    walletAddress: this.walletAddress,
    balance: +this.balance.toFixed(4),
    role: this.role,
    likes: this.likes.map(String),
    following: this.following,
    mintedFromDrop: this.mintedFromDrop,
    notify: this.notify,
    createdAt: this.createdAt,
  }
}

export default mongoose.model('User', userSchema)
