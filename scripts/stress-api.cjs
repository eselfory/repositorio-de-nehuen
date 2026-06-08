require('dotenv').config({ path: 'apps/backend/.env' })
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()
const baseUrl = 'http://localhost:4000/api'

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {})
    }
  })
  const text = await response.text()
  let body = text
  try {
    body = text ? JSON.parse(text) : null
  } catch {}
  return { status: response.status, body }
}

async function login(email, password) {
  const result = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  })
  if (!result.body?.token) throw new Error(`Login fallo para ${email}`)
  return { Authorization: `Bearer ${result.body.token}` }
}

async function main() {
  const adminHeaders = await login('admin@kiosko.com', 'admin123')
  const cajeroHeaders = await login('cajero@kiosko.com', 'cajero123')
  const testStartedAt = new Date()

  const producto = await prisma.producto.findUniqueOrThrow({
    where: { codigoBarras: '7790001000011' }
  })
  await prisma.producto.update({
    where: { id: producto.id },
    data: { stockActual: 3, precioVenta: 1200, activo: true }
  })

  const concurrentes = await Promise.all(
    Array.from({ length: 10 }, () =>
      request('/ventas', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          metodoPago: 'EFECTIVO',
          items: [{ productoId: producto.id, cantidad: 1 }]
        })
      })
    )
  )

  const stockFinal = await prisma.producto.findUniqueOrThrow({ where: { id: producto.id } })
  const successes = concurrentes.filter((result) => result.status === 201).length
  const conflicts = concurrentes.filter((result) => result.status === 409).length

  const cajeroCreaProducto = await request('/productos', {
    method: 'POST',
    headers: cajeroHeaders,
    body: JSON.stringify({
      nombre: 'Producto no autorizado',
      categoriaId: producto.categoriaId,
      precioCompra: 1,
      precioVenta: 2,
      stockActual: 1
    })
  })

  const sinToken = await request('/productos')

  await prisma.venta.deleteMany({ where: { createdAt: { gte: testStartedAt } } })
  await prisma.stockMovimiento.deleteMany({ where: { productoId: producto.id, createdAt: { gte: testStartedAt } } })
  await prisma.producto.update({
    where: { id: producto.id },
    data: { stockActual: producto.stockActual, precioVenta: producto.precioVenta, activo: producto.activo }
  })

  const results = {
    concurrentSales: { successes, conflicts, stockFinal: stockFinal.stockActual },
    cajeroCreateProductStatus: cajeroCreaProducto.status,
    unauthenticatedProductsStatus: sinToken.status,
    passed:
      successes === 3 &&
      conflicts === 7 &&
      stockFinal.stockActual === 0 &&
      cajeroCreaProducto.status === 403 &&
      sinToken.status === 401
  }

  console.log(JSON.stringify(results, null, 2))
  if (!results.passed) process.exitCode = 1
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
