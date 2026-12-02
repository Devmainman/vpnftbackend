import mongoose from 'mongoose'

// One connection per process. On Vercel a warm function instance reuses it across requests.
let pending = null

export default async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection
  if (!process.env.MONGO_URI) throw new Error('Missing required environment variables: MONGO_URI')
  if (!pending) {
    pending = mongoose
      .connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      })
      .then((m) => {
        console.log(`MongoDB connected: ${m.connection.host}/${m.connection.name}`)
        return m.connection
      })
      .catch((err) => {
        pending = null // allow the next request to retry
        throw err
      })
  }
  return pending
}
