import 'dotenv/config'
import mongoose from 'mongoose'
import connectDB from '../config/db.js'
import User from '../models/User.js'

// Usage: npm run make-admin -- someone@example.com   (add --revoke to remove admin rights)
const email = (process.argv[2] || '').toLowerCase()
const revoke = process.argv.includes('--revoke')

if (!email || email.startsWith('--')) {
  console.error('Usage: npm run make-admin -- <email of an existing account> [--revoke]')
  process.exit(1)
}
try {
  await connectDB()
  const user = await User.findOneAndUpdate({ email }, { role: revoke ? 'user' : 'admin' }, { new: true })
  if (!user) { console.error(`No account with email ${email} — sign up on the website first.`); process.exitCode = 1 }
  else console.log(`${user.username} (${user.email}) is now ${user.role === 'admin' ? 'an admin' : 'a regular user'}`)
} finally {
  await mongoose.disconnect()
}
