import type { NextFunction, Response } from 'express'
import { prisma } from '../prisma/client.js'
import type { AuthRequest } from '../types.js'

export function audit(modulo: string, accion: string) {
  return async (req: AuthRequest, _res: Response, next: NextFunction) => {
    try {
      if (req.user) {
        await prisma.auditoria.create({
          data: {
            usuarioId: req.user.id,
            modulo,
            accion,
            ip: req.ip,
            detalle: { method: req.method, path: req.path }
          }
        })
      }
    } catch (error) {
      console.warn('No se pudo registrar auditoria', error)
    }
    next()
  }
}
