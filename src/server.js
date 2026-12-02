// Long-running server for local development or any Node host (`npm run dev` / `npm start`).
// On Vercel the entry point is api/index.js instead.
import 'dotenv/config'
import app, { ready } from './app.js'

const PORT = Number(process.env.PORT) || 5000

try {
  await ready()
  app.listen(PORT, () => console.log(`VPNFT API listening on http://localhost:${PORT}`))
} catch (err) {
  console.error('Failed to start:', err.message)
  process.exit(1)
}
