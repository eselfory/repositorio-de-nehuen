import type { NextFunction, Response } from 'express'
import jwt from 'jsonwebtoken'
import { prisma } from '../prisma/client.js'
import type { AuthRequest } from '../types.js'

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ message: 'Token requerido' })
  }

  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: 'JWT_SECRET no configurado' })
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET) as { userId: string }
    const usuario = await prisma.usuario.findFirst({
      where: { id: payload.userId, activo: true },
      include: { rol: true }
    })

    if (!usuario) {
      return res.status(401).json({ message: 'Usuario no valido' })
    }

    req.user = {
      id: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol.nombre,
      permisos: usuario.rol.permisos as Record<string, unknown>
    }
    next()
  } catch {
    return res.status(401).json({ message: 'Token invalido' })
  }
}
