import type { NextFunction, Request, Response } from 'express'

type Bucket = {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

// Limpia entradas expiradas cada 5 minutos para evitar memory leak
setInterval(() => {
  const now = Date.now()
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}, 5 * 60 * 1000).unref()

export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now()
    const key = `${req.ip}:${req.path}`
    const bucket = buckets.get(key)

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs })
      return next()
    }

    bucket.count += 1

    if (bucket.count > max) {
      return res.status(429).json({ message: 'Demasiados intentos. Proba de nuevo en unos minutos.' })
    }

    return next()
  }
}
