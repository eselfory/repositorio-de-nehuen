export type Rol = 'ADMIN' | 'ENCARGADO' | 'CAJERO'

export type Usuario = {
  id: string
  nombre: string
  email: string
  rol: Rol
  permisos: Record<string, unknown>
}

export type Categoria = {
  id: string
  nombre: string
  icono?: string
  color?: string
}

export type Producto = {
  id: string
  nombre: string
  descripcion?: string
  codigoBarras?: string
  categoria?: Categoria
  precioCompra: string | number
  precioVenta: string | number
  stockActual: number
  stockMinimo: number
  fechaVencimiento?: string | null
}

export type Venta = {
  id: string
  numero: number
  total: string | number
  metodoPago: string
  estado: 'COMPLETADA' | 'ANULADA' | string
  createdAt: string
  detalles: Array<{ cantidad: number; producto?: Producto }>
}
