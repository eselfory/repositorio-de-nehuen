import type { Request } from 'express'

export type AuthUser = {
  id: string
  nombre: string
  email: string
  rol: string
  permisos: Record<string, unknown>
}

export type AuthRequest = Request & {
  user?: AuthUser
}
