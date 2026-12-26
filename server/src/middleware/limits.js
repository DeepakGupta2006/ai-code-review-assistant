import { rateLimit, ipKeyGenerator } from 'express-rate-limit'

// Reads a positive whole number from the environment, otherwise uses the default.
// (The environment names let tests and deployments change the limits without code changes.)
function num(name, fallback) {
  const n = Number(process.env[name])
  return Number.isInteger(n) && n > 0 ? n : fallback
}

export function makeLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7', // sends RateLimit headers so clients can see what is left
    legacyHeaders: false,
    // Logged-in requests are counted per user. Anything else is counted per IP address.
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
    handler: (req, res) => res.status(429).json({ error: message }),
  })
}

const MINUTE = 60 * 1000

// Every /api request, per IP address (a safety net against floods)
export const apiLimiter = makeLimiter({
  windowMs: 15 * MINUTE,
  limit: num('RATE_LIMIT_API', 600),
  message: 'Too many requests. Please wait a few minutes and try again.',
})

// Creating reviews (paste or upload): each one runs the analysis tools, which is heavy work
export const createLimiter = makeLimiter({
  windowMs: 10 * MINUTE,
  limit: num('RATE_LIMIT_CREATE', 30),
  message: 'You are creating reviews very quickly. Please wait a few minutes and try again.',
})

// AI review and documentation: each one uses the Gemini quota
export const aiLimiter = makeLimiter({
  windowMs: 10 * MINUTE,
  limit: num('RATE_LIMIT_AI', 10),
  message: 'You have used the AI a lot in the last few minutes. Please wait a bit and try again.',
})
