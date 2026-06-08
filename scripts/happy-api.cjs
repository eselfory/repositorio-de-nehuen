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

async function main() {
  const login = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@kiosko.com', password: 'admin123' })
  })
  if (!login.body?.token) throw new Error('Login admin fallo')

  const headers = { Authorization: `Bearer ${login.body.token}` }
  const testStartedAt = new Date()
  const producto = await prisma.producto.findUniqueOrThrow({ where: { codigoBarras: '7790001000011' } })
  await prisma.venta.deleteMany({ where: { createdAt: { gte: testStartedAt } } })
  await prisma.stockMovimiento.deleteMany({ where: { productoId: producto.id, createdAt: { gte: testStartedAt } } })
  await prisma.producto.update({
    where: { id: producto.id },
    data: { stockActual: producto.stockActual, precioVenta: producto.precioVenta, activo: producto.activo }
  })

  const asistencia = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'Vendi una coca' })
  })
  const confirmToken = asistencia.body?.datos?.confirmToken
  const confirmacion = await request('/asistente/confirmar', {
    method: 'POST',
    headers,
    body: JSON.stringify({ confirmToken })
  })
  const replay = await request('/asistente/confirmar', {
    method: 'POST',
    headers,
    body: JSON.stringify({ confirmToken })
  })
  const productoFinal = await prisma.producto.findUniqueOrThrow({ where: { id: producto.id } })

  const results = {
    assistantGeneratedConfirmation: asistencia.status === 200 && asistencia.body?.confirmar === true && Boolean(confirmToken),
    assistantConfirmStatus: confirmacion.status,
    assistantReplayStatus: replay.status,
    stockAfterAssistantSale: productoFinal.stockActual,
    passed:
      asistencia.status === 200 &&
      asistencia.body?.confirmar === true &&
      confirmacion.status === 200 &&
      replay.status === 400 &&
      productoFinal.stockActual === 23
  }

  await prisma.producto.update({
    where: { id: producto.id },
    data: { stockActual: 24, precioVenta: 1200, activo: true }
  })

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
