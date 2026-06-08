import { Router } from 'express'
import { prisma } from '../../prisma/client.js'
import { requireAuth } from '../../middleware/auth.js'
import { startOfDayAR, endOfDayAR } from '../../utils/dates.js'

export const dashboardRouter = Router()

dashboardRouter.use(requireAuth)

dashboardRouter.get('/', async (_req, res) => {
  const inicio = startOfDayAR()
  const fin = endOfDayAR()

  type ProductoRaw = { id: string; nombre: string; stockActual: number; stockMinimo: number; precioCompra: string; precioVenta: string }
  type VentaHoraRaw = { hora: number; ventas: string }

  const [ventasHoy, ultimasVentas, stockBajo, porVencer, ventasPorHora] = await Promise.all([
    prisma.venta.aggregate({
      where: { createdAt: { gte: inicio, lt: fin }, estado: 'COMPLETADA' },
      _sum: { total: true },
      _count: true
    }),
    prisma.venta.findMany({
      where: { estado: 'COMPLETADA' },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { detalles: { include: { producto: true } }, usuario: true }
    }),
    prisma.$queryRaw<ProductoRaw[]>`
      SELECT id, nombre, "stockActual", "stockMinimo", "codigoBarras", "precioCompra", "precioVenta"
      FROM "Producto"
      WHERE activo = true AND "stockActual" <= "stockMinimo"
      ORDER BY "stockActual" ASC
      LIMIT 8
    `,
    prisma.producto.findMany({
      where: { activo: true, fechaVencimiento: { gte: new Date(), lte: new Date(Date.now() + 1000 * 60 * 60 * 24 * 15) } },
      orderBy: { fechaVencimiento: 'asc' },
      take: 6
    }),
    prisma.$queryRaw<VentaHoraRaw[]>`
      SELECT EXTRACT(HOUR FROM "createdAt" AT TIME ZONE 'America/Argentina/Buenos_Aires') AS hora,
             SUM(total) AS ventas
      FROM "Venta"
      WHERE "createdAt" >= ${inicio} AND "createdAt" < ${fin} AND estado = 'COMPLETADA'
      GROUP BY hora
      ORDER BY hora
    `
  ])

  const horasMap = new Map<number, number>()
  for (const row of ventasPorHora) {
    horasMap.set(Number(row.hora), Number(row.ventas))
  }

  const serieVentas = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((h) => ({
    hora: `${String(h).padStart(2, '0')}:00`,
    ventas: horasMap.get(h) ?? 0
  }))

  // Ventas de ayer para comparación
  const iniciAyer = new Date(inicio)
  iniciAyer.setDate(iniciAyer.getDate() - 1)
  const finAyer = new Date(inicio)

  const ventasAyer = await prisma.venta.aggregate({
    where: { createdAt: { gte: iniciAyer, lt: finAyer }, estado: 'COMPLETADA' },
    _sum: { total: true },
    _count: true
  })

  // Gastos del día
  const gastosHoy = await prisma.gasto.aggregate({
    where: { createdAt: { gte: inicio, lt: fin } },
    _sum: { monto: true }
  }).catch(() => ({ _sum: { monto: null } }))

  const total = Number(ventasHoy._sum.total ?? 0)
  const totalAyer = Number(ventasAyer._sum.total ?? 0)
  const gastos = Number(gastosHoy._sum.monto ?? 0)
  const ticketPromedio = ventasHoy._count > 0 ? Math.round(total / ventasHoy._count) : 0
  const variacion = totalAyer > 0 ? Math.round(((total - totalAyer) / totalAyer) * 100) : null

  res.json({
    ventasDelDia: total,
    cantidadVentas: ventasHoy._count,
    ticketPromedio,
    gananciaEstimada: Math.round(total * 0.32 - gastos),
    gastosDelDia: gastos,
    variacionVsAyer: variacion,
    stockBajo,
    ultimasVentas,
    alertas: [
      ...stockBajo.map((p: ProductoRaw) => `Quedan ${p.stockActual} de ${p.nombre}. Conviene reponer.`),
      ...porVencer.map((p) => `${p.nombre} esta proximo a vencer.`)
    ].slice(0, 6),
    serieVentas
  })
})
