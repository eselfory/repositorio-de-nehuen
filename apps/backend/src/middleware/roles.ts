import type { NextFunction, Response } from 'express'
import type { AuthRequest } from '../types.js'

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      return res.status(403).json({ message: 'Permisos insuficientes' })
    }
    next()
  }
}
