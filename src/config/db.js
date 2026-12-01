import mongoose from 'mongoose'

export default async function connectDB() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set — copy .env.example to .env and fill it in')
  const conn = await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
  })
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`)
  return conn
}
