// Vercel serverless entry: every request is routed here (see vercel.json).
// The same Express app runs as a normal server locally via `npm run dev` / `npm start`.
//
// The app is loaded with a dynamic import so a startup failure (missing environment
// variables, database unreachable, a module error) comes back as a readable JSON error
// and in the function logs, instead of a bare FUNCTION_INVOCATION_FAILED page.

let loaded = null
const load = () => {
  if (!loaded) loaded = import('../src/app.js').catch((err) => { loaded = null; throw err })
  return loaded
}

const send = (req, res, status, body, allowedOrigin) => {
  // Include CORS headers so the website can actually read the error message
  const origin = req.headers.origin
  if (origin && allowedOrigin?.(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

// Only configuration-level reasons are shown to callers; everything else stays in the logs.
const publicReason = (err) => {
  const m = String(err?.message || '')
  if (err?.expose) return m
  if (/ENOTFOUND|ECONNREFUSED|querySrv|Server selection timed out|Could not connect|bad auth|Authentication failed|whitelist|not authorized/i.test(m)) {
    return 'Cannot reach MongoDB. Check MONGO_URI and allow Vercel in Atlas Network Access (0.0.0.0/0).'
  }
  return 'The API failed to start. See the Vercel function logs for details.'
}

export default async function handler(req, res) {
  let mod
  try {
    mod = await load()
  } catch (err) {
    console.error('[startup] app failed to load:', err)
    return send(req, res, 500, { stage: 'load', message: publicReason(err) })
  }

  // CORS preflights and the health check don't need the database
  const path = (req.url || '').split('?')[0]
  if (req.method === 'OPTIONS' || path === '/api/health') {
    mod.ready().catch(() => {}) // start connecting in the background for the next request
    return mod.default(req, res)
  }

  try {
    await mod.ready() // DB connection + one-time seeding, reused while the instance is warm
  } catch (err) {
    console.error('[startup] ready() failed:', err?.message || err)
    return send(req, res, 503, { stage: 'startup', message: publicReason(err) }, mod.allowedOrigin)
  }
  return mod.default(req, res)
}
